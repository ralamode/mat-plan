/**
 * OPS-1 — one rule: a deployment's environment must agree with the database it is pointed at.
 *
 * Plan: docs/plans/ops-1-preview-isolation.md. Procedure: docs/runbooks.md → OPS-1.
 *
 * Until OPS-1, every Vercel scope shared one `DATABASE_URL`, so a preview deployment of any pull
 * request read and wrote **production** — two minors' logged bodyweight. Previews now get a separate,
 * seed-only Neon project whose database is named with `preview` in it, and this module is what makes
 * a mis-wiring fail **loudly** instead of silently reaching production.
 *
 * Lives here (not in `apps/web/lib/`) because there are two consumers in two packages: the app's
 * `lib/env.ts` and `packages/db`'s migrate/seed scripts, which hold DDL rights and previously took
 * whatever connection string they were handed.
 *
 * ## The rule
 *
 *   databaseUrl absent                  -> pass   (nothing to connect to)
 *   database name unparseable or empty  -> THROW  (fail closed)
 *   VERCEL_ENV === 'production'         -> the name must NOT contain 'preview'
 *   VERCEL_ENV set, anything else       -> the name MUST contain 'preview'
 *   VERCEL_ENV absent, host is local    -> pass   (dev, CI, e2e, PGlite, screenshots)
 *   VERCEL_ENV absent, host NOT local   -> THROW  unless allowLiveDb
 *
 * **The last line is why this is fail-CLOSED.** `VERCEL_ENV` is a Vercel *system* environment
 * variable, gated on the project's "Enable access to System Environment Variables" toggle — so a
 * rule keyed only on `VERCEL_ENV` would silently no-op if that toggle were ever off, leaving exactly
 * the hole OPS-1 exists to close. Keying the "no environment declared" case off database *locality*
 * removes that dependency: off Vercel every caller in this repo already targets localhost, so the
 * only process needing `ALLOW_LIVE_DB=1` is `pnpm dev:prod`, which exists to hit live Neon on purpose.
 *
 * Note that anything other than `production` must name a preview database — `development` included,
 * because Vercel's Development scope held the same production values and `vercel env pull` would hand
 * them to a laptop.
 *
 * ## No message ever says anything about DATABASE_URL
 *
 * These throws happen at module import, so a message becomes a Vercel build-log line and, in a live
 * deployment, a Sentry event. Every message is one of the `DB_ENV_MESSAGE` builders below and
 * interpolates only non-secret values (`VERCEL_ENV`, a caller-supplied context label) — never the
 * host, the user, the password, or even the database name. They carry the *rule* instead of the
 * observed value, which is just as actionable. The colocated test asserts message **equality**
 * against these constants, because `expect(msg).not.toContain(password)` passes vacuously.
 *
 * Zero-dependency and pure on purpose: no env reads, no `server-only`, no zod, so both consumers and
 * the unit test can call it directly.
 */

/** The two estates the migrator can be aimed at. `development` is not a migration target. */
export const MIGRATION_TARGETS = ['production', 'preview'] as const;
export type MigrationTarget = (typeof MIGRATION_TARGETS)[number];

/**
 * The preview database's name, and the token the rule actually matches on.
 *
 * **Load-bearing, not a style preference:** the guard compares `VERCEL_ENV` against the database name
 * because that is the only thing available inside a deployment that inspects the *real connection
 * string* rather than another declaration. The runbook names the Neon database `mat_plan_preview` for
 * this reason. Consequence, stated plainly: the rule cannot catch a preview database someone named
 * like production, nor a production database renamed to contain `preview`.
 */
export const PREVIEW_DB_NAME = 'mat_plan_preview';
export const PREVIEW_DB_NAME_TOKEN = 'preview';

/**
 * Hosts that mean "this is a throwaway database on this machine".
 *
 * `[::1]` as well as `::1`: the WHATWG `URL` parser returns IPv6 hostnames **bracketed**, so a set
 * holding only the bare form would miss `postgres://u:p@[::1]:5432/db`.
 */
const LOCAL_DB_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0']);

/** The database name from a connection string, or `null` when there isn't one. Fail closed. */
export function databaseNameOf(connectionString: string): string | null {
  let pathname: string;
  try {
    pathname = new URL(connectionString).pathname;
  } catch {
    return null;
  }
  // A Postgres URL has exactly one path segment: `postgres://user:pass@host:port/<database>`.
  // Both `postgres://u:p@h` and `postgres://u:p@h/` parse fine and yield '' — a string with no
  // database selected at all, which must fail rather than quietly satisfy a `production` check.
  const raw = pathname.replace(/^\//, '');
  // 🔴 **DECODED, as the driver decodes it** (`PRIV-3` RC review). `pg-connection-string` 2.14.1
  // connects to `decodeURI(pathname)`, so `mat_plan_%70review` IS the preview database to `pg`
  // while the raw path reads `mat_plan_%70review` here. The `hasHostOverride` rule below, applied to
  // the path: a guard that inspects a different representation than the consumer is not a guard.
  // A malformed escape makes `decodeURI` throw; that is not a name we can vouch for, so fail closed.
  let name: string;
  try {
    name = decodeURI(raw);
  } catch {
    return null;
  }
  return name.length > 0 ? name : null;
}

/** Whether the connection string points at this machine. Unparseable => not local (fail closed). */
/**
 * ⚠️ **A libpq `host=` / `hostaddr=` parameter OVERRIDES the host in the URL**, so
 * `postgres://u:pw@localhost/db?host=ep-x.aws.neon.tech` displays as local and connects to Neon.
 * `pg-connection-string` honours it and `packages/db/src/client.ts` hands the raw string to `Pool`,
 * so without this the predicate proves the wrong thing. It is a documented form (unix-socket
 * directories, Cloud SQL), not an exotic one. 🔴 **Hardened when AUTH-1 1c-3a promoted this function
 * from "which database" to "is authentication on".**
 */
export function hasHostOverride(connectionString: string): boolean {
  // 🔴 **DECODE first.** The first version of this matched raw text — `/[?&](host|hostaddr)=/i` —
  // and `pg-connection-string` **decodes** the parameter key, so `?%68ost=ep-prod.aws.neon.tech`
  // read as local while `pg` connected to Neon. Verified against the pinned parser, which returns
  // `host: 'ep-prod.aws.neon.tech'` for exactly that string. A guard that inspects a different
  // representation than the consumer is not a guard.
  try {
    const params = new URL(connectionString).searchParams;
    return params.has('host') || params.has('hostaddr');
  } catch {
    // Unparseable: fall back to the raw scan rather than answering "no override". `isLocalDbHost`
    // returns false for an unparseable string anyway, so this only has to avoid answering *yes*.
    return /[?&](host|hostaddr)=/i.test(connectionString);
  }
}

export function isLocalDbHost(connectionString: string): boolean {
  if (hasHostOverride(connectionString)) return false;
  try {
    return LOCAL_DB_HOSTS.has(new URL(connectionString).hostname);
  } catch {
    return false;
  }
}

/** Whether a database NAME (not a URL) is a preview database's. */
export function namesPreviewDatabase(databaseName: string): boolean {
  return databaseName.toLowerCase().includes(PREVIEW_DB_NAME_TOKEN);
}

const RUNBOOK = 'docs/runbooks.md -> OPS-1';

/**
 * Every message this module can throw. Builders, not bare strings, because each names the rule it
 * enforces — but they interpolate only non-secret values. Nothing derived from `DATABASE_URL`,
 * including the database name, appears in any of them. The test pins this key set, so adding a
 * message forces a test edit.
 */
export const DB_ENV_MESSAGE = {
  unknownDatabase: (context: string) =>
    `${context}: refusing to connect — the connection string names no database. ` +
    `It must end in /<database>. (${RUNBOOK})`,

  expectedPreviewDatabase: (vercelEnv: string) =>
    `Refusing to boot: VERCEL_ENV=${vercelEnv}, but DATABASE_URL does not name a preview database ` +
    `— its database name must contain "${PREVIEW_DB_NAME_TOKEN}". A non-production deployment must ` +
    `never hold the production connection string. Fix the Vercel ${vercelEnv} scope; do NOT set ` +
    `SKIP_ENV_VALIDATION. (${RUNBOOK})`,

  unexpectedPreviewDatabase: () =>
    `Refusing to boot: VERCEL_ENV=production, but DATABASE_URL names a preview database (its ` +
    `database name contains "${PREVIEW_DB_NAME_TOKEN}"), so production would serve preview data. ` +
    `(${RUNBOOK})`,

  remoteDatabaseWithoutEnvironment: (context: string) =>
    `${context}: refusing to connect to a NON-LOCAL database when VERCEL_ENV is not set, because ` +
    `the environment cannot be verified. On Vercel this means "Enable access to System Environment ` +
    `Variables" is OFF — turn it on. Off Vercel, set ALLOW_LIVE_DB=1 to target a live database ` +
    `deliberately (that is what \`pnpm dev:prod\` does). (${RUNBOOK})`,

  migrationTargetMismatch: (expected: MigrationTarget) =>
    `Refusing to migrate: EXPECTED_DB_ENV=${expected}, but the connection string does not name a ` +
    `${expected} database (a preview database's name contains "${PREVIEW_DB_NAME_TOKEN}"; ` +
    `production's must not). Check which secret this job was given. (${RUNBOOK})`,

  unknownMigrationTarget: (expected: string) =>
    `EXPECTED_DB_ENV=${expected} is not a migration target. Use one of: ` +
    `${MIGRATION_TARGETS.join(', ')}. (${RUNBOOK})`,

  nonLocalDatabase: (context: string) =>
    `${context}: refusing to target a non-local database. This tool only ever touches a ` +
    `Postgres on this machine (an embedded cluster, or CI's service container). (${RUNBOOK})`,
} as const;

/**
 * **A harness's tripwire: refuse any database that is not on this machine.** The embedded-Postgres
 * harnesses (`apps/web/scripts/embedded-pg.ts`) and the concurrency runner
 * (`packages/db/scripts/concurrency/`) migrate, seed and write test rows, so a shell that still holds
 * production's URL must get a refusal, never a test row. Here rather than in either package because
 * both call it and `packages/db` exports nothing a script in `apps/web` can import (Beta 1 G1 chunk
 * 2w, 2w0). Its message names no host: it can land in a public CI log.
 */
export function assertLocalDbUrl(url: string, context: string): void {
  if (isLocalDbHost(url)) return;
  throw new Error(DB_ENV_MESSAGE.nonLocalDatabase(context));
}

/**
 * The app-side guard. Called UNCONDITIONALLY from `apps/web/lib/env.ts` — deliberately outside the
 * `SKIP_ENV_VALIDATION` gate, because leaving it inside would make one Vercel environment variable a
 * silent kill switch for the whole of OPS-1, and a red build is exactly the moment someone reaches
 * for that flag. (`pnpm preview:check` also fails if `SKIP_ENV_VALIDATION` exists in any scope.)
 */
export function assertDatabaseEnvironment(input: {
  /** `process.env.VERCEL_ENV` — set by the platform at build AND runtime; absent off Vercel. */
  vercelEnv: string | undefined;
  /** `process.env.DATABASE_URL`. Absent => nothing to connect to => nothing to check. */
  databaseUrl: string | undefined;
  /** The deliberate opt-in for a non-local database off Vercel (`pnpm dev:prod`). */
  allowLiveDb: boolean;
  context?: string;
}): void {
  const context = input.context ?? 'lib/env.ts';
  if (!input.databaseUrl) return;

  const databaseName = databaseNameOf(input.databaseUrl);
  if (databaseName === null) throw new Error(DB_ENV_MESSAGE.unknownDatabase(context));

  const vercelEnv = input.vercelEnv?.trim();
  if (vercelEnv) {
    // A Vercel CUSTOM environment reports its own slug here, outside the documented three. Treating
    // anything that is not 'production' as needing a preview database is the safe direction.
    if (vercelEnv === 'production') {
      if (namesPreviewDatabase(databaseName)) {
        throw new Error(DB_ENV_MESSAGE.unexpectedPreviewDatabase());
      }
      return;
    }
    if (!namesPreviewDatabase(databaseName)) {
      throw new Error(DB_ENV_MESSAGE.expectedPreviewDatabase(vercelEnv));
    }
    return;
  }

  if (isLocalDbHost(input.databaseUrl)) return;
  if (input.allowLiveDb) return;
  throw new Error(DB_ENV_MESSAGE.remoteDatabaseWithoutEnvironment(context));
}

/**
 * The migrator-side guard, for `packages/db/scripts/migrate.ts` and `seed.ts`.
 *
 * Those scripts took whatever `DATABASE_URL_UNPOOLED` they were handed. OPS-1 adds a SECOND migrator
 * secret, so the mis-paste is now live in both directions, and the quieter one is worse: the
 * production string in `PREVIEW_DATABASE_URL_UNPOOLED` DDLs and seeds production (the seed is
 * `ON CONFLICT DO NOTHING`, so it is silent), while the preview string in `DATABASE_URL_UNPOOLED`
 * leaves the production job **green** as production stops being migrated and drifts.
 *
 * `expected` is `EXPECTED_DB_ENV`, set by each workflow. Unset => no check, so local runs, CI and
 * `db:verify` are untouched.
 */
export function assertMigrationTarget(
  expected: string | undefined,
  connectionString: string,
  context = 'migrator',
): void {
  const want = expected?.trim();
  if (!want) return;
  if (!(MIGRATION_TARGETS as readonly string[]).includes(want)) {
    throw new Error(DB_ENV_MESSAGE.unknownMigrationTarget(want));
  }
  const target = want as MigrationTarget;

  const databaseName = databaseNameOf(connectionString);
  if (databaseName === null) throw new Error(DB_ENV_MESSAGE.unknownDatabase(context));

  if (namesPreviewDatabase(databaseName) !== (target === 'preview')) {
    throw new Error(DB_ENV_MESSAGE.migrationTargetMismatch(target));
  }
}

/**
 * 🔴 **`CAT-3` K29: a database the seed may fill with fixtures** — one on this machine, or one whose
 * name marks it as the preview database. The ONE rule for both sides of K29: `packages/db`'s seed
 * refuses `SEED_FIXTURES=1` for any other (`assertFixturesTargetAllowed`), and the app reads the
 * fixture movement library only on one of these (`catalogLibraryNameFor`).
 *
 * Accepted limits, shared with the guards above: a production database named `*preview*`, or a
 * tunnel to production on localhost, passes. `VERCEL_ENV` is the app's second check. The seed has no
 * second check against production until CAT-3's fresh start: its ownership check (`seed`) refuses only
 * a database whose live households none carry the seed's `public_id`, and production's still does.
 */
export function isFixturesDatabase(connectionString: string): boolean {
  return (
    isLocalDbHost(connectionString) || namesPreviewDatabase(databaseNameOf(connectionString) ?? '')
  );
}

/**
 * The two movement libraries (`CAT-3` K29): `'catalog'` is `CATALOG_MOVEMENTS`, the approved entries;
 * `'fixture'` is `CATALOG_FIXTURE`, the test library. A name, not the list, so this module and the
 * seed's options stay free of the library's data; each side maps the name to its list once.
 */
export const CATALOG_LIBRARY_NAMES = ['catalog', 'fixture'] as const;
export type CatalogLibraryName = (typeof CATALOG_LIBRARY_NAMES)[number];

/**
 * **The movement library an app reads (`CAT-3` K29).** `'fixture'` exactly when the database is one
 * the seed fills with fixtures AND the deployment is not production; `'catalog'` otherwise. It never
 * throws: it only chooses, and the default is the real library. The fixture one needs positive proof
 * (a local host or a preview name), so an unparseable string, a remote database with no name, a
 * `host=` override and production all read the real library. Decided once, at module scope, by
 * `apps/web/lib/env.ts`.
 */
export function catalogLibraryNameFor(input: {
  /** `process.env.DATABASE_URL`. */
  databaseUrl: string | undefined;
  /** `process.env.VERCEL_ENV`. */
  vercelEnv: string | undefined;
}): CatalogLibraryName {
  if (input.vercelEnv?.trim() === 'production') return 'catalog';
  if (!input.databaseUrl) return 'catalog';
  return isFixturesDatabase(input.databaseUrl) ? 'fixture' : 'catalog';
}

/**
 * K29 condition 2: the start-up line logged once when an app reads the fixture library, and never
 * otherwise. Fixed text, pinned by equality: it names the rule and nothing from the URL, because it
 * lands in CI's public `next build` log.
 */
export const CATALOG_LIBRARY_FIXTURE_NOTICE =
  'catalog library: CATALOG_FIXTURE (isFixturesDatabase(DATABASE_URL), not production; CAT-3 K29)';
