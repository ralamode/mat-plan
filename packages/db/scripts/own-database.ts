import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { assertLocalDbUrl } from '@mat-plan/shared';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

import { createDb, createDbPool } from '../src/client';
import { resolveSeedOptions, SEED_FIXTURES_ENV, seed } from '../src/seed';

/**
 * **A database of its own for a script that needs a real Postgres** (the race cases, `db:concurrency`,
 * and the timing run, `db:timing`): created on a server on this machine, migrated, seeded, handed to
 * `run`, and dropped. Its name says which script made it, so one left by a killed run is recognisable.
 */

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));

/** What a database can be for: the word in its name, and whether it is seeded with the fixture
 * household and library or with the reference data and the real library. */
const OWN_DATABASES = { race: { fixtures: true }, timing: { fixtures: false } } as const;
export type OwnDatabaseKind = keyof typeof OWN_DATABASES;
const OWN_DATABASE_NAME = new RegExp(
  `^mat_plan_(${Object.keys(OWN_DATABASES).join('|')})_[0-9a-f]{16}$`,
);

/** A fresh name for one run's database: the prefix and 16 random hex digits. */
function ownDatabaseName(kind: OwnDatabaseKind): string {
  return `mat_plan_${kind}_${randomBytes(8).toString('hex')}`;
}

/**
 * Whether `name` is one made here. A database is created and dropped by name, and an identifier
 * cannot be a bind parameter, so the name spliced in (quoted by `escapeIdentifier`) is checked against
 * this exact shape first: nothing from a URL or an argument ever reaches the DDL.
 */
function isOwnDatabaseName(name: string): boolean {
  return OWN_DATABASE_NAME.test(name);
}

/** `url` with its database replaced by `database`; user, host, port and parameters are kept. */
function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

async function prepare(url: string, fixtures: boolean): Promise<void> {
  const pool = createDbPool(url);
  try {
    await migrate(createDb(pool), { migrationsFolder });
    await seed(
      createDb(pool),
      resolveSeedOptions(fixtures ? { [SEED_FIXTURES_ENV]: '1' } : {}, url),
    );
  } finally {
    await pool.end();
  }
}

/** Run `run` on a new database, dropped afterwards. A server not on this machine is refused before
 * anything connects. */
export async function withOwnDatabase<T>(
  options: {
    kind: OwnDatabaseKind;
    adminUrl: string;
    /** The command's name, for its messages. */
    context: string;
  },
  run: (url: string) => Promise<T>,
): Promise<T> {
  const { kind, adminUrl, context } = options;
  const { fixtures } = OWN_DATABASES[kind];
  assertLocalDbUrl(adminUrl, context);
  const database = ownDatabaseName(kind);
  if (!isOwnDatabaseName(database)) throw new Error(`${context}: a malformed database name`);
  const url = withDatabase(adminUrl, database);
  assertLocalDbUrl(url, context);

  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  // An identifier cannot be a bind parameter. The name is made here, checked against its exact shape
  // above, and quoted besides.
  const quoted = admin.escapeIdentifier(database);
  await admin.query(`CREATE DATABASE ${quoted}`);
  console.log(
    `▸ ${context}: a database of its own, migrated and seeded${fixtures ? ' with the fixtures' : ''}`,
  );
  try {
    await prepare(url, fixtures);
    return await run(url);
  } finally {
    await admin.query(`DROP DATABASE IF EXISTS ${quoted} WITH (FORCE)`).catch(() => {
      // A database left behind is named for its run; an error here would hide `run`'s own.
    });
    await admin.end();
  }
}
