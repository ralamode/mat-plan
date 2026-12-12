import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { DrizzleQueryError, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { driverErrorOf } from './corrections/redact';
import {
  CONNECTION_DROPPED,
  MIGRATE_FAILURE_RUNBOOK,
  migrateFailureLines,
  redactedConstraint,
  redactedTable,
} from './migrate-failure';

/**
 * Values that must never reach the log. Visibly synthetic, and shaped like what a real row holds:
 * an email, and a lower-case slug that passes the constraint field's shape check.
 */
const SECRET = 'leak.fixture.0001@example.test';
const SLUG = 'leak_fixture_slug';

const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));
const MIGRATIONS = join(PACKAGE_DIR, 'migrations');

/** The first line, pinned here rather than read off the formatter the script itself runs. */
const firstLine = (code: string, constraint = 'unknown', table = 'unknown') =>
  `✗ db:migrate failed: SQLSTATE ${code}, constraint ${constraint}, table ${table}`;

/**
 * Migrations that fail on an existing row, run through drizzle's own migrator against a real
 * Postgres (PGlite in process), so each error has the shape and fields the server gives it. The
 * production script uses node-postgres; both carry Postgres's fields under the same names. No
 * statement names a value, so `field` (where Postgres put the value) is the only place it can come from.
 */
const FAILURES = [
  {
    label: 'a backfill UPDATE that a new CHECK refuses',
    sql: `ALTER TABLE "households" ADD CONSTRAINT "households_name_check" CHECK (position('#' in "name") = 0);
--> statement-breakpoint
UPDATE "households" SET "name" = "name" || '#';`,
    field: 'detail', // Failing row contains (…)
    line: firstLine('23514', 'households_name_check', 'households'),
  },
  {
    label: 'a unique index over a duplicated value',
    sql: `CREATE UNIQUE INDEX "households_name_unique" ON "households" ("name");`,
    field: 'detail', // Key ("name")=(…) is duplicated.
    line: firstLine('23505', 'households_name_unique', 'households'),
  },
  {
    label: 'a cast in USING',
    sql: `ALTER TABLE "households" ALTER COLUMN "name" TYPE integer USING "name"::integer;`,
    field: 'message', // invalid input syntax for type integer: "…"
    line: firstLine('22P02'),
  },
  {
    label: 'a DO $$ pre-check that raises with the row in its message',
    sql: `DO $$ DECLARE v text; BEGIN SELECT "name" INTO v FROM "households" WHERE "name" LIKE '%@%' LIMIT 1; RAISE EXCEPTION 'refused: %', v; END $$;`,
    field: 'message',
    line: firstLine('P0001'),
  },
  {
    label: 'a DO $$ block that sets CONSTRAINT from a row (a value that passes the shape check)',
    sql: `DO $$ DECLARE v text; BEGIN SELECT "name" INTO v FROM "households" WHERE "name" NOT LIKE '%@%' LIMIT 1; RAISE EXCEPTION 'refused' USING CONSTRAINT = v; END $$;`,
    field: 'constraint',
    line: firstLine('P0001'),
  },
] as const;

describe('migrateFailureLines: a failed migration prints no row value (migrate.ts)', () => {
  let client: PGlite;
  let dir: string;

  beforeAll(async () => {
    client = new PGlite();
    // `households` is a real table name, so the redacted table is printed when Postgres names it.
    await client.exec(`CREATE TABLE "households" ("name" text NOT NULL);
      INSERT INTO "households" ("name") VALUES ('${SECRET}'), ('${SECRET}'), ('${SLUG}');`);
    dir = mkdtempSync(join(tmpdir(), 'migrate-failure-'));
  });

  afterAll(async () => {
    await client.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** Pending migrations as drizzle reads them: a journal and one file each, in a folder of its own. */
  function folderOf(name: string, statements: readonly string[]): string {
    const folder = join(dir, name);
    mkdirSync(join(folder, 'meta'), { recursive: true });
    const entries = statements.map((statement, idx) => {
      const tag = `000${idx}_${name}`;
      writeFileSync(join(folder, `${tag}.sql`), statement);
      return { idx, version: '7', when: 1_700_000_000_000 + idx, tag, breakpoints: true };
    });
    writeFileSync(
      join(folder, 'meta', '_journal.json'),
      JSON.stringify({ version: '7', dialect: 'postgresql', entries }),
    );
    return folder;
  }

  async function failureOf(folder: string): Promise<unknown> {
    try {
      await migrate(drizzle(client), { migrationsFolder: folder });
    } catch (err) {
      return err;
    }
    throw new Error(`${folder}: the migration was expected to fail and did not`);
  }

  it.each(FAILURES.map((f, n) => [f.label, n, f] as const))('🔴 %s', async (_label, n, failure) => {
    const folder = folderOf(`case_${n}`, [failure.sql]);
    const err = await failureOf(folder);
    expect(err).toBeInstanceOf(DrizzleQueryError);
    const field = String((driverErrorOf(err) as Record<string, unknown>)[failure.field]);
    expect(
      field.includes(SECRET) || field.includes(SLUG),
      `non-vacuity: Postgres put the row's value in ${failure.field}: ${field}`,
    ).toBe(true);

    const lines = migrateFailureLines(err, folder);
    expect(lines.join('\n')).not.toContain(SECRET);
    expect(lines.join('\n')).not.toContain(SLUG);
    expect(lines[0]).toBe(failure.line);
    expect(lines.at(-1)).toBe(`  Next: ${MIGRATE_FAILURE_RUNBOOK}.`);
  });

  it('🔴 the pending set is one transaction: an earlier file that succeeded is rolled back too', async () => {
    const folder = folderOf('rollback', [
      `INSERT INTO "households" ("name") VALUES ('applied-then-rolled-back');`,
      FAILURES[0].sql,
    ]);
    const err = await failureOf(folder);
    expect(migrateFailureLines(err, folder)[0]).toBe(FAILURES[0].line);

    const db = drizzle(client);
    const rows = await db.execute(sql`SELECT "name" FROM "households" ORDER BY "name"`);
    expect(rows.rows).toEqual([{ name: SECRET }, { name: SECRET }, { name: SLUG }]);
    const journal = await db.execute(
      sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations`,
    );
    expect(journal.rows).toEqual([{ n: 0 }]);
  });
});

describe('redactedTable and redactedConstraint', () => {
  const pgError = (fields: Record<string, unknown>) =>
    Object.assign(new Error('x'), { code: '23514', ...fields });

  it("prints a table only when it is one of this schema's tables", () => {
    expect(redactedTable(pgError({ table: 'entries' }))).toBe('entries');
    expect(redactedTable(new DrizzleQueryError('q', [], pgError({ table: 'entries' })))).toBe(
      'entries',
    );
    // A lower-case value looks like a table name; only the list tells them apart.
    expect(redactedTable(pgError({ table: 'ada' }))).toBe('unknown');
    expect(redactedTable(pgError({ table: SECRET }))).toBe('unknown');
    expect(redactedTable(pgError({ table: undefined }))).toBe('unknown');
    expect(redactedTable(null)).toBe('unknown');
  });

  it('prints a constraint only when a checked-in migration names it, as a whole word', () => {
    expect(redactedConstraint(pgError({ constraint: 'entries_amended_check' }), MIGRATIONS)).toBe(
      'entries_amended_check',
    );
    expect(redactedConstraint(pgError({ constraint: SLUG }), MIGRATIONS)).toBe('unknown');
    // A fragment of a real name is not a name.
    expect(redactedConstraint(pgError({ constraint: 'entries_amended' }), MIGRATIONS)).toBe(
      'unknown',
    );
    expect(
      redactedConstraint(pgError({ constraint: 'entries_amended_check' }), '/nonexistent'),
    ).toBe('unknown');
  });
});

/** The startup reply and per-query replies of a minimal Postgres server, enough for node-postgres. */
const message = (type: string, payload: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeInt32BE(payload.length + 4);
  return Buffer.concat([Buffer.from(type), length, payload]);
};
const cstring = (text: string) => Buffer.from(`${text}\0`);
const AUTH_OK = message('R', Buffer.from([0, 0, 0, 0]));
const ready = (status: 'I' | 'T') => message('Z', Buffer.from(status));

/**
 * A server that answers every query until the transaction's `BEGIN`, then drops the connection: at the
 * `BEGIN` itself, or at the first statement inside the transaction. Either way the socket of a client
 * drizzle holds checked out goes away, the path pg reports with an `'error'` event.
 */
async function droppingServer(
  at: 'begin' | 'after-begin',
): Promise<{ server: Server; port: number }> {
  const server = createServer((socket: Socket) => {
    let started = false;
    let inTransaction = false;
    socket.on('error', () => undefined);
    socket.on('data', (chunk) => {
      if (!started) {
        started = true;
        socket.write(Buffer.concat([AUTH_OK, ready('I')]));
        return;
      }
      const text = chunk
        .toString('utf8', 5, chunk.length - 1)
        .trim()
        .toLowerCase();
      if (inTransaction || (at === 'begin' && text.startsWith('begin'))) {
        socket.resetAndDestroy();
        return;
      }
      if (text.startsWith('begin')) inTransaction = true;
      const tag = text.split(/\s/)[0].toUpperCase();
      socket.write(Buffer.concat([message('C', cstring(tag)), ready(inTransaction ? 'T' : 'I')]));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('no port');
  return { server, port: address.port };
}

describe('migrate.ts, run as migrate.yml runs it', () => {
  /** The script, with nothing from this environment but PATH: it cannot reach a real database. */
  const runScript = (url: string) =>
    new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve) => {
      // Not spawnSync: that would block the event loop the fake server answers on.
      const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/migrate.ts'], {
        cwd: PACKAGE_DIR,
        env: { PATH: process.env.PATH, DATABASE_URL_UNPOOLED: url },
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (d: Buffer) => (stdout += d.toString()));
      child.stderr.on('data', (d: Buffer) => (stderr += d.toString()));
      // A hung run is killed here, so a failing test leaves no process behind.
      const stop = setTimeout(() => child.kill('SIGKILL'), 20_000);
      child.on('close', (status) => {
        clearTimeout(stop);
        resolve({ status, stdout, stderr });
      });
    });

  const redactedLines = (code: string) => [
    firstLine(code),
    ...migrateFailureLines(Object.assign(new Error('x'), { code }), MIGRATIONS).slice(1),
  ];

  it('🔴 a refused connection exits 1 and prints only the redacted lines: no stack, no error object', () => {
    // Nothing listens on port 1, so the first query fails.
    const run = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/migrate.ts'], {
      cwd: PACKAGE_DIR,
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH,
        DATABASE_URL_UNPOOLED: 'postgres://fixture:fixture@127.0.0.1:1/none',
      },
      timeout: 60_000,
    });
    expect(run.status, run.stderr).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr.trimEnd().split('\n')).toEqual(redactedLines('ECONNREFUSED'));
  });

  // At `BEGIN` the driver's own error arrives (ECONNRESET). Inside the transaction, drizzle's
  // `rollback` on the dead client fails too, and its error, which has no code, replaces the first.
  it.each([
    ['after-begin', 'unknown'],
    ['begin', 'ECONNRESET'],
  ] as const)(
    '🔴 a connection dropped on the client drizzle holds (%s) prints fixed lines and exits 1',
    async (at, code) => {
      const { server, port } = await droppingServer(at);
      try {
        const run = await runScript(`postgres://fixture:fixture@127.0.0.1:${port}/none`);
        expect(run.status, run.stderr).toBe(1);
        expect(run.stdout).toBe('');
        const lines = run.stderr.trimEnd().split('\n');
        expect(
          lines.filter((l) => l !== CONNECTION_DROPPED),
          run.stderr,
        ).toEqual(redactedLines(code));
      } finally {
        server.close();
      }
    },
    30_000,
  );
});
