import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';

import { PGlite } from '@electric-sql/pglite';
import { DrizzleQueryError, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MIGRATE_FAILURE_RUNBOOK, migrateFailureLines, redactedTable } from './migrate-failure';

/**
 * The value that must never reach the log. Visibly synthetic, and shaped like what a real row holds
 * (an email, free text), so each refusal below puts it where Postgres really puts a row's values.
 */
const SECRET = 'leak.fixture.0001@example.test';

/** Everything Node would have printed for an unhandled rejection: message, stack, cause, every field. */
const unhandled = (err: unknown) => inspect(err, { depth: 10 });

/**
 * A migration that fails on an existing row, run through drizzle's own migrator against a real
 * Postgres (PGlite in process), so the error has the shape and the fields the server gives it. The
 * production script uses node-postgres; both drivers carry Postgres's fields under the same names.
 */
const FAILURES = [
  {
    label: 'a CHECK added over an existing row (detail: "Failing row contains …")',
    sql: `ALTER TABLE "households" ADD CONSTRAINT "households_name_check" CHECK ("name" <> '${SECRET}');`,
    code: '23514',
    constraint: 'households_name_check',
    table: 'households',
  },
  {
    label: 'a unique index over a duplicated value (detail: "Key (…)=(…) is duplicated.")',
    sql: `CREATE UNIQUE INDEX "households_name_unique" ON "households" ("name");`,
    code: '23505',
    constraint: 'households_name_unique',
    table: 'households',
  },
  {
    label: 'a cast in USING (the message itself holds the value)',
    sql: `ALTER TABLE "households" ALTER COLUMN "name" TYPE integer USING "name"::integer;`,
    code: '22P02',
    constraint: 'unknown',
    table: 'unknown',
  },
  {
    label: "a DO $$ pre-check that raises with the row's value (message and where)",
    sql: `DO $$ DECLARE v text; BEGIN SELECT "name" INTO v FROM "households" LIMIT 1; RAISE EXCEPTION 'refused: %', v; END $$;`,
    code: 'P0001',
    constraint: 'unknown',
    table: 'unknown',
  },
] as const;

describe('migrateFailureLines: a failed migration prints no row value (migrate.ts)', () => {
  let client: PGlite;
  let dir: string;

  beforeAll(async () => {
    client = new PGlite();
    // `households` is a real table name here, so the redacted table is printed when Postgres names it.
    await client.exec(`CREATE TABLE "households" ("name" text NOT NULL);
      INSERT INTO "households" ("name") VALUES ('${SECRET}'), ('${SECRET}');`);
    dir = mkdtempSync(join(tmpdir(), 'migrate-failure-'));
  });

  afterAll(async () => {
    await client.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** One failing migration as drizzle reads one: a journal and its file, in a folder of its own. */
  async function failingMigration(n: number, statement: string): Promise<unknown> {
    const folder = join(dir, `case-${n}`);
    mkdirSync(join(folder, 'meta'), { recursive: true });
    const tag = `0000_case_${n}`;
    writeFileSync(join(folder, `${tag}.sql`), statement);
    writeFileSync(
      join(folder, 'meta', '_journal.json'),
      JSON.stringify({
        version: '7',
        dialect: 'postgresql',
        entries: [{ idx: 0, version: '7', when: 1_700_000_000_000 + n, tag, breakpoints: true }],
      }),
    );
    try {
      await migrate(drizzle(client), { migrationsFolder: folder });
    } catch (err) {
      return err;
    }
    throw new Error(`case ${n}: the migration was expected to fail and did not`);
  }

  it.each(FAILURES.map((f, n) => [f.label, n, f] as const))('🔴 %s', async (_label, n, failure) => {
    const err = await failingMigration(n, failure.sql);
    expect(err).toBeInstanceOf(DrizzleQueryError);
    expect(unhandled(err), 'non-vacuity: printed whole, the error carries the value').toContain(
      SECRET,
    );

    const lines = migrateFailureLines(err);
    expect(lines.join('\n')).not.toContain(SECRET);
    expect(lines[0]).toBe(
      `✗ db:migrate failed: SQLSTATE ${failure.code}, constraint ${failure.constraint}, table ${failure.table}`,
    );
    expect(lines.at(-1)).toBe(`  Next: ${MIGRATE_FAILURE_RUNBOOK}.`);
  });

  it('rolled the failed migration back: the rows are as they were', async () => {
    const rows = await drizzle(client).execute(sql`SELECT count(*)::int AS n FROM "households"`);
    expect(rows.rows).toEqual([{ n: 2 }]);
  });
});

describe('redactedTable', () => {
  it("prints a table only when it is one of this schema's tables", () => {
    const pgError = (table: unknown) => Object.assign(new Error('x'), { code: '23514', table });
    expect(redactedTable(pgError('entries'))).toBe('entries');
    expect(redactedTable(new DrizzleQueryError('q', [], pgError('entries')))).toBe('entries');
    // A lower-case value looks like a table name; only the list tells them apart.
    expect(redactedTable(pgError('ada'))).toBe('unknown');
    expect(redactedTable(pgError(SECRET))).toBe('unknown');
    expect(redactedTable(pgError(undefined))).toBe('unknown');
    expect(redactedTable(null)).toBe('unknown');
  });
});

describe('migrate.ts, run as migrate.yml runs it', () => {
  it('🔴 a failure exits 1 and prints only the redacted lines: no stack, no error object', () => {
    const packageDir = fileURLToPath(new URL('..', import.meta.url));
    // Nothing listens on port 1, so the first query fails: the path every failure takes to the log.
    const run = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/migrate.ts'], {
      cwd: packageDir,
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH,
        DATABASE_URL_UNPOOLED: 'postgres://fixture:fixture@127.0.0.1:1/none',
      },
      timeout: 60_000,
    });
    expect(run.status, run.stderr).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr.trim().split('\n')).toEqual(
      migrateFailureLines(Object.assign(new Error('x'), { code: 'ECONNREFUSED' })),
    );
  });
});
