import { globSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { codeMentions } from '../../../packages/shared/src/test-support/code-mentions';
import { code, WEB_DIR } from './source-scan';

/**
 * `docs/plans/beta1-join.md`, PR 1, "Deploy window": code that is live while a migration adds a
 * column to `admissions` keeps working only if it never names every column of the table. Drizzle
 * does that in these shapes, each of which fails with `42703` while the schema is ahead of the
 * database:
 *
 * - an `insert`, which lists every column of the schema, given or not;
 * - a bare `.select()` or `.returning()`, or `.selectDistinctOn([…])` with no fields;
 * - the table itself as a selected field, or spread into the fields;
 * - the relational query (`db.query.admissions`), and `getTableColumns(admissions)`.
 *
 * The one insert is the admit core's. No page or action calls it yet: `program-imports.test.ts` pins
 * that `admitAddress` has no importer in the app. The operator does not run it in that window.
 *
 * The bare calls are refused anywhere in a file that names the table, whichever table they read: a
 * scan of the text cannot tell, and no such file has one. An alias of the table (`const t = admissions`)
 * is not followed. Tests and scripts are not scanned: neither
 * is deployed.
 */
const REPO = resolve(WEB_DIR, '../..');
const TABLE = /\badmissions\b/;
const INSERTER = 'packages/db/src/admit/core.ts';

const deployed = [
  ...globSync('apps/web/{app,components,lib}/**/*.{ts,tsx}', { cwd: REPO }),
  ...globSync('packages/db/src/**/*.ts', { cwd: REPO }),
].filter((f) => !/\.test\.tsx?$/.test(f));

const namers = deployed.filter((f) => codeMentions(join(REPO, f), TABLE));

const EVERY_COLUMN = [
  /\.(?:select|selectDistinct|returning)\(\s*\)/,
  /\.selectDistinctOn\(\s*\[[^\]]*\]\s*\)/,
  /\.(?:select\w*|returning)\([^{;]*\{(?:[^}]*(?:[:{,]|\.\.\.))?\s*(?:schema\s*\.\s*)?admissions\s*[,}]/,
  /\bquery\s*\.\s*admissions\b/,
  /\bgetTableColumns\(\s*(?:schema\s*\.\s*)?admissions\b/,
];
const INSERT = /\.insert\(\s*(?:schema\s*\.\s*)?admissions\b/;

describe('deployed code never names every column of admissions', () => {
  it('finds the files that read and write the table', () => {
    expect(namers).toEqual(
      expect.arrayContaining([
        INSERTER,
        'packages/db/src/queries/setup/admission.ts',
        'packages/db/src/queries/setup/purge.ts',
        'packages/db/src/writers/setup/setup-household.ts',
      ]),
    );
  });

  it.each([
    'db.select().from(admissions)',
    'db.selectDistinctOn([admissions.email]).from(admissions)',
    'db.select({ admission: schema.admissions }).from(schema.admissions)',
    'db.select({ id: admissions.id, admissions }).from(admissions)',
    'db.select({ admissions }).from(admissions)',
    'db.select({ ...admissions }).from(admissions)',
    'tx.update(admissions).set(x).returning({ row: admissions })',
    'db.query.admissions.findFirst()',
    'getTableColumns(schema.admissions)',
  ])('refuses %s', (text) => {
    expect(EVERY_COLUMN.some((shape) => shape.test(text))).toBe(true);
  });

  it('allows named columns', () => {
    const text = 'db.select({ id: admissions.id, e: schema.admissions.email }).from(admissions)';
    expect(EVERY_COLUMN.some((shape) => shape.test(text))).toBe(false);
  });

  it('selects and returns named columns only', () => {
    const offenders = namers.filter((f) => {
      const text = code(join(REPO, f));
      return EVERY_COLUMN.some((shape) => shape.test(text));
    });
    expect(offenders, 'Name the columns: see this file’s docblock.').toEqual([]);
  });

  it('inserts from the admit core alone', () => {
    const inserters = namers.filter((f) => INSERT.test(code(join(REPO, f))));
    expect(inserters, 'An insert lists every column: see this file’s docblock.').toEqual([
      INSERTER,
    ]);
  });
});
