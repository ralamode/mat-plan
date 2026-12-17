import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { code } from '@/test/source-scan';

/**
 * **TEN-1 1d — the DAL-side structural guard.** It catches the common forms; `db:verify` is the proof.
 *
 * Two claims about `apps/web/lib/dal/` **and every directory beneath it**, each as its own assertion
 * with its own exception list:
 *
 * 1. **nothing reaches the database without resolving or being handed a household scope** — exception:
 *    `ALLOWED_UNSCOPED` below, **two** `catalog.ts` entries, both global reference reads (TEN-2b
 *    removed the third, `findOrCreateMovementId`, by scoping it), and household setup's write,
 *    whose caller has no household yet (chunk 2w 2w1);
 * 2. **nothing builds its own ownership predicate** — exception: `household.ts#reportScopeMiss`, the
 *    existence-only probe.
 *
 * **These two lists are the source of truth.** [write-path.md](../../../../docs/features/write-path.md)
 * (invariant 2, Traps) points here rather than restating them. If another exception is ever needed,
 * that is a design question, not an edit to this file.
 *
 * ## ⚠️ What it catches, stated plainly
 *
 * It matches **source text**, so it catches the common forms — `db.` / `(db, …)` reaches, and
 * `eq` / `isNull` / `inArray` on an ownership column of `schema.profiles`, across line breaks. It does
 * not catch an aliased import, a column reached through another name, or SQL built some other way.
 * Isolation is **proved** by `db:verify`'s two-household matrix and `db:mutations`; this file keeps
 * the obvious regressions from reaching it.
 *
 * ## Why this file could not be written before 1c
 *
 * The plan ([ten-1-household-scope.md](../../../../docs/plans/ten-1-household-scope.md) → chunk 1d)
 * is explicit: *"written earlier it ships with an allowlist that then has to shrink, and an allowlist
 * that shrinks is one nobody audits."* 1b converted the three profile-resolution sites plus everything
 * `ownedEntryIds` reaches; 1c converted the tail and took the hand-written predicate count to **zero**.
 * So these lists are final. ✅ **The one remaining change has happened**: TEN-2b scoped
 * `findOrCreateMovementId`, and the dead-entry assertion below is what forced its entry out rather
 * than letting it stand. Two entries and one, and nothing is owed.
 *
 * ## ⚠️ What this is NOT — `packages/db/src/scope.test.ts` (1b) owns the other half
 *
 * That file guards the scope **type's containment**: no defaulted `scope` parameter, no re-export or
 * alias of the script constructor, `apps/web` never naming it, exactly one module reading
 * `scope.householdId`, exactly one deriving a scope from a request, and `verify.ts` minting at most
 * two. **None of that is repeated here.** This file asks the one question that one cannot: does every
 * `lib/dal` path to the database actually carry a scope, and does any of them still scope by hand?
 *
 * ## ⚠️ And it is one of three vehicles, not the proof
 *
 * Stated plainly so it is not over-claimed. A **call-site** guard cannot see SQL: delete the household
 * conjunct from `isLiveProfile` and `db:verify`'s matrix goes red in both directions while this file
 * stays **green** (the plan's § Test plan says so, and `db:mutations`' patch 01 demonstrates it).
 * Conversely a site that drops the scope entirely is caught only here. Assertion 1 also cannot see a
 * function that resolves a scope and then forgets to pass it into *one* of its queries —
 * `reportScopeMiss` is literally that shape, legitimately, which is why assertion 2 exists and
 * allowlists it separately.
 *
 * ## How it reads the source
 *
 * Comments are **stripped** (the `pages-need-a-session.test.ts` idiom), so a `// TODO: getHouseholdScope()`
 * cannot satisfy the guard and a docblock that *describes* the hazard — this one included — cannot
 * trip it. The unit is a **top-level declaration, exported or not**: a private helper that reaches
 * `db` unscoped is the same leak as a public one, and `export.ts` → `liveMatchesFor` is exactly that
 * shape (it takes a `HouseholdScope` and is never exported).
 */

const DAL_DIR = dirname(fileURLToPath(import.meta.url));

/**
 * Every non-test source file under a directory, **at any depth**, as a path relative to it.
 *
 * 🔴 **A recursive glob, not `*.ts` (FAM-1 step 0b).** The top-level glob was right while `lib/dal` was
 * flat. (The pattern is not quoted here: it holds the two characters that end a block comment.)
 * FAM-1 gives two lanes a directory each (`lib/dal/program/`, `lib/dal/day/`), and a file placed in
 * one would have been outside both assertions below while this suite stayed green: the count floors
 * only say the scan found *something*, never that it found *everything*. The self-check at the end of
 * this file plants a nested leak and watches both detectors see it, because neither directory holds
 * a query yet and a widened glob that matched nothing new would look exactly like this one.
 *
 * A declaration's id is its relative path plus its name (`program/workouts.ts#saveWorkout`), so the
 * two exception lists keep working unchanged and a nested entry names its directory.
 */
const sourceFilesUnder = (dir: string): string[] =>
  globSync('**/*.ts', { cwd: dir })
    .filter((f) => !f.endsWith('.test.ts'))
    .sort();

const dalFiles = sourceFilesUnder(DAL_DIR);

/**
 * Where a top-level declaration begins. Everything up to the next one is its body, which is all the
 * matching below needs — nothing in this directory nests a declaration at column 0.
 */
const DECL_RE =
  /^(?:export\s+)?(?:declare\s+)?(?:async\s+)?(?:function|const|let|var|class|type|interface)\s+([\w$]+)/gm;

type Decl = { id: string; body: string };

function declarationsIn(dir: string, file: string): Decl[] {
  const src = code(join(dir, file));
  const starts = [...src.matchAll(DECL_RE)].map((m) => ({ at: m.index, name: m[1]! }));
  return starts.map((s, i) => ({
    id: `${file}#${s.name}`,
    body: src.slice(s.at, starts[i + 1]?.at ?? src.length),
  }));
}

/**
 * The declarations of one `lib/dal` file. One parameter on purpose: it is passed straight to
 * `flatMap`, which would hand an optional second parameter the element's index.
 */
const declarationsOf = (file: string): Decl[] => declarationsIn(DAL_DIR, file);

/**
 * Does this declaration hand the Drizzle client to the database?
 *
 * Two shapes, and they are the only two in this directory: `db.select(…)` / `await db\n.insert(…)`
 * (a query built here) and `writerOrQuery(db, …)` (a single-sourced core in `packages/db`). The
 * lookbehind keeps `globalForDb`, `createDb` and the `'./db'` specifier out.
 */
const REACHES_DB = /(?<![\w$.])db\s*\.|\(\s*db\s*[,)]/;

/**
 * **The household resolvers, a COPY of `packages/db/src/scope.test.ts` → `SCOPE_RESOLVERS`** (the
 * list guard 5 keeps out of every layer above this one). A copy because importing a test file
 * registers its tests a second time; the assertion below fails if the two differ, so a resolver
 * added there is recognised here in the same PR.
 */
const SCOPE_RESOLVERS = ['getHouseholdScope', 'rowScope'] as const;

/**
 * Does it carry a household scope? Either it resolves one itself (`await getHouseholdScope()`, or
 * another resolver in `SCOPE_RESOLVERS`, such as the row writes' `await rowScope(id)`: the `lib/dal`
 * rule, invariant 2: nothing above this layer holds a scope) or it is handed one as a
 * `HouseholdScope` by a caller in this layer that did.
 *
 * One more spelling of "resolves one itself": a resolver as the FIRST element of an awaited
 * `Promise.all([…])` (PERF-3 2b: a ✓ reads its scope and the activity type together, as
 * `const [scope, …] = await Promise.all([rowScope(id), …])`). Only the first position, so the scope
 * is the destructured first value; a resolver later in the array is not recognised. Like the plain
 * `await <resolver>(` form, it does not check that the value is then used (a text-scan limit).
 */
const RESOLVER_CALL = `(?:${SCOPE_RESOLVERS.join('|')})\\(`;
const CARRIES_SCOPE = new RegExp(
  `await\\s+${RESOLVER_CALL}|await\\s+Promise\\.all\\(\\s*\\[\\s*${RESOLVER_CALL}|\\bHouseholdScope\\b`,
);

/**
 * **Exception list 1 — three entries, all in `catalog.ts`: two reference reads and one write.** This
 * list is the source of truth; `write-path.md` points here.
 *
 * The reason **is** the entry: a future author adding a fourth has to write one, next to the three
 * above it, in the file CI runs — which is the whole point of a list over a regex. A new read that
 * touches **household data** does not belong here at all; it belongs in a function that resolves
 * `getHouseholdScope()`.
 */
const ALLOWED_UNSCOPED: Readonly<Record<string, string>> = {
  'catalog.ts#getActivityTypeByKey':
    '`activity_types` is global reference data seeded from `packages/shared` (architecture.md § 4), ' +
    'with NO `household_id` column to scope by. Resolving an activity type reveals nothing about ' +
    'any household.',
  'catalog.ts#getMetricDefinition':
    '`metric_definitions` — same: global, seeded from the same consts, no household column.',
  // Chunk 2w 2w1: the one write whose caller has no household yet.
  'setup/setup.ts#setupHouseholdForCaller':
    'Household setup makes the household, so its caller holds none and there is no scope to ' +
    'resolve or be handed. It is addressed by the session principal alone; the writer re-checks ' +
    "the caller's memberships and replay itself, and mints the new household's scope only from " +
    'its own INSERT … RETURNING (`writers/setup/scope.ts`). Proved in `db:verify` ' +
    '(`scripts/verify/setup.ts`) and the concurrency runner, not here.',
  // ✅ `catalog.ts#findOrCreateMovementId` WAS the third entry; **TEN-2b deleted it.** The function
  // takes a `HouseholdScope` now and resolves global-first, so it no longer appears in `unscoped` —
  // and the dead-entry assertion below is what FORCED the removal, rather than leaving it standing
  // as coverage nobody re-earned. That is the mechanism working as designed, so do not re-add it.
  //
  // ⚠️ **This does NOT mean "no residual", and this file must not read as if it does.** TEN-2c dropped
  // `movements_slug_unique`, so the denial window is closed and that core's `23505` fallback is
  // unreachable (kept one more PR for the deploy race, TEN-2d). What survives is the pre-2b rows still
  // at `household_id IS NULL`, which global-first serves to every household — closing at TEN-2c-1, the
  // failure. It is a **schema window, not a scoping gap**, which is why it is not an entry here:
  // it is recorded in `db:verify` → "TEN-1 1d: the catalog verdict" and in
  // `packages/db/src/writers/movement-catalog.ts`'s docblock.
};

describe('every lib/dal path to the database carries a household scope (TEN-1 1d)', () => {
  const declarations = dalFiles.flatMap(declarationsOf);
  const reachingDb = declarations.filter((d) => REACHES_DB.test(d.body));
  const unscoped = reachingDb.filter((d) => !CARRIES_SCOPE.test(d.body));

  it('finds the source (an empty glob would pass everything below)', () => {
    expect(dalFiles.length, 'apps/web/lib/dal/**/*.ts').toBeGreaterThan(5);
    expect(declarations.length, 'top-level declarations parsed').toBeGreaterThan(30);
    expect(reachingDb.length, 'declarations that reach `db`').toBeGreaterThan(10);
  });

  it('can see a scoped reach AND an unscoped one (neither detector is vacuous)', () => {
    // If either regex silently stopped matching, the assertions below would pass by finding nothing.
    expect(reachingDb.map((d) => d.id)).toContain('profiles.ts#getProfileByPublicId');
    expect(unscoped.map((d) => d.id)).toContain('catalog.ts#getActivityTypeByKey');
  });

  it('sees a row write scoped by rowScope (PERF-3 2a): it reaches db and carries a scope', () => {
    // `logDayRow` names no `HouseholdScope` and never calls `getHouseholdScope()`: its scope is
    // `await rowScope(…)`'s. Without that alternative in CARRIES_SCOPE it would be in `unscoped`.
    const ids = (ds: Decl[]) => ds.map((d) => d.id);
    expect(ids(reachingDb)).toContain('day/day.ts#logDayRow');
    expect(ids(unscoped)).not.toContain('day/day.ts#logDayRow');
  });

  it('reads a resolver first in an awaited Promise.all as a resolved scope, and only first (PERF-3 2b)', () => {
    expect(
      CARRIES_SCOPE.test('const [scope, t] = await Promise.all([\n  rowScope(id),\n  t()])'),
    ).toBe(true);
    expect(CARRIES_SCOPE.test('await Promise.all([getHouseholdScope(), t()])')).toBe(true);
    // Not first, not awaited, or not a listed resolver: none of these is a resolved scope.
    expect(CARRIES_SCOPE.test('await Promise.all([t(), rowScope(id)])')).toBe(false);
    expect(CARRIES_SCOPE.test('const p = Promise.all([rowScope(id), t()])')).toBe(false);
    expect(CARRIES_SCOPE.test('await Promise.all([resolveRow(id), t()])')).toBe(false);
  });

  it('its resolver list is the one guard 5 keeps above lib/dal (scope.test.ts → SCOPE_RESOLVERS)', () => {
    const scopeTest = readFileSync(
      join(DAL_DIR, '../../../../packages/db/src/scope.test.ts'),
      'utf8',
    );
    const there = scopeTest.match(/export const SCOPE_RESOLVERS = \[([^\]]*)\]/)?.[1];
    expect(there, 'SCOPE_RESOLVERS in packages/db/src/scope.test.ts').toBeDefined();
    const names = [...there!.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(names).toEqual([...SCOPE_RESOLVERS]);
  });

  it('no unallowlisted declaration reaches `db` without one', () => {
    expect(
      unscoped.map((d) => d.id).filter((id) => !(id in ALLOWED_UNSCOPED)),
      'a lib/dal path to the database with no household scope: resolve getHouseholdScope() in it, ' +
        'or take a HouseholdScope from a caller in this layer that did (write-path.md invariant 2)',
    ).toEqual([]);
  });

  it('the allowlist carries no dead entry (it forced TEN-2b to delete its own)', () => {
    // The `household-synthetic-is-dark.test.ts` lesson: an allowlist that cannot go stale. An entry
    // for a function that no longer exists, or that now carries a scope, is coverage nobody
    // re-earned — and it is how `findOrCreateMovementId` would quietly have stayed listed after
    // TEN-2b scoped it. It did not: this assertion is what made that deletion non-optional.
    const live = new Set(unscoped.map((d) => d.id));
    expect(
      Object.keys(ALLOWED_UNSCOPED).filter((id) => !live.has(id)),
      'an allowlist entry that no longer describes anything — delete it in the PR that fixed it',
    ).toEqual([]);
  });
});

/**
 * The predicate is `packages/db/src/writers/ownership.ts` → `isLiveProfile(publicId, scope)` /
 * `inHousehold(scope)`. It had **eleven** hand-typed copies before V1-24; TEN-1 1c took the count
 * to zero. A security predicate is the last thing that should drift between call sites, and the
 * compiler cannot see a twelfth copy — it type-checks perfectly, it is just scoped weaker.
 *
 * At module scope since FAM-1 step 0b, so the sub-directory self-check at the end of this file runs
 * this detector and not a copy of it.
 */
const OWNERSHIP_COLUMN =
  /\b(?:eq|isNull|inArray)\(\s*schema\.profiles\.(?:publicId|householdId|deletedAt)\b/;

describe('no lib/dal function builds its own ownership predicate (TEN-1 1d)', () => {
  /**
   * **Exception list 2 — one declaration.** `household.ts#reportScopeMiss`, ADR 0006 obligation 3's
   * existence-only probe: deliberately unscoped, because telling `cross_household` from
   * `unknown_resource` is the entire signal the scoped predicate destroys. It selects only the
   * public id it was asked for (for a program, a workout or a prescription id it asks for a row
   * outside the caller's household, through `programBlockInHousehold`, negated: FAM-1 C11),
   * returns `void` (so it cannot be copied into something that returns data) and swallows its own
   * errors; the external answer is still a 404. Documented at the call site.
   *
   * Note this is also the one declaration assertion 1 above **cannot** see: it resolves a scope (to
   * classify the outcome) and then queries without it, so it reads as scoped there. Two assertions,
   * two exception lists, for exactly that reason.
   */
  const PROBE = 'household.ts#reportScopeMiss';

  /**
   * Matched per comment-stripped DECLARATION BODY, not per line — so a predicate broken across lines
   * (`eq(\n  schema.profiles.publicId, …)`) is still one match. The self-check below uses the same
   * `declarationsOf` and `OWNERSHIP_COLUMN` (it cannot call this function, which filters the probe
   * out), so the detector it proves non-vacuous is the one the assertion uses.
   */
  const handWritten = (file: string) =>
    declarationsOf(file)
      .filter((d) => d.id !== PROBE && OWNERSHIP_COLUMN.test(d.body))
      .map((d) => d.id);

  it('can see a hand-written predicate (the detector is not vacuous)', () => {
    expect(dalFiles.length).toBeGreaterThan(5);
    const probe = declarationsOf('household.ts').find((d) => d.id === PROBE);
    expect(probe, `${PROBE} exists (an exception for nothing is a dead entry)`).toBeDefined();
    expect(OWNERSHIP_COLUMN.test(probe!.body)).toBe(true);
  });

  it.each(dalFiles.map((f) => [f]))('%s', (file) => {
    const hits = handWritten(file);
    expect(
      hits,
      `${file} builds an ownership predicate by hand — use isLiveProfile(publicId, scope) or ` +
        'inHousehold(scope) from packages/db/src/writers/ownership.ts, never a copy',
    ).toEqual([]);
  });
});

/**
 * 🔴 **The scan reaches sub-directories, shown on a planted leak (FAM-1 step 0b).**
 *
 * `lib/dal/program/` and `lib/dal/day/` are scanned from the PR that creates them, before either
 * holds a query. So the real tree cannot show that a nested file is seen, and the widened glob would
 * pass every assertion above whether or not it matched one. This plants the two shapes the guard
 * exists for, below the top level of a throwaway directory, and runs the **same** file listing,
 * declaration parser and detectors over it.
 *
 * ⚠️ It writes to the OS temp directory, never into `lib/dal`: a fixture leak inside the scanned tree
 * would be a real finding in the two suites above for as long as the test ran.
 */
describe('the scan covers sub-directories (FAM-1 step 0b)', () => {
  /** Runs `check` against a directory holding one top-level file and two nested ones. */
  function withPlantedTree(check: (dir: string) => void): void {
    const dir = mkdtempSync(join(tmpdir(), 'mat-plan-dal-scan-'));
    try {
      mkdirSync(join(dir, 'program'));
      mkdirSync(join(dir, 'day', 'rows'), { recursive: true });
      writeFileSync(
        join(dir, 'top.ts'),
        'export async function scopedRead() {\n  const scope = await getHouseholdScope();\n  return db.select();\n}\n',
      );
      writeFileSync(
        join(dir, 'program', 'leak.ts'),
        'export async function unscopedRead() {\n  return db.select();\n}\n',
      );
      writeFileSync(
        join(dir, 'day', 'rows', 'predicate.ts'),
        'export async function handRolled(scope: HouseholdScope) {\n' +
          '  return db.select().where(\n    eq(\n      schema.profiles.publicId, id));\n}\n',
      );
      writeFileSync(join(dir, 'program', 'leak.test.ts'), 'export const ignored = db.select();\n');
      check(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('lists a nested file by its relative path, at any depth, and still skips tests', () => {
    withPlantedTree((dir) => {
      expect(sourceFilesUnder(dir)).toEqual(['day/rows/predicate.ts', 'program/leak.ts', 'top.ts']);
    });
  });

  it('sees an unscoped reach in a sub-directory, and names the directory in its id', () => {
    withPlantedTree((dir) => {
      const unscoped = sourceFilesUnder(dir)
        .flatMap((f) => declarationsIn(dir, f))
        .filter((d) => REACHES_DB.test(d.body) && !CARRIES_SCOPE.test(d.body))
        .map((d) => d.id);
      // `top.ts#scopedRead` reaches `db` too and is absent: the detector separates the two.
      expect(unscoped).toEqual(['program/leak.ts#unscopedRead']);
    });
  });

  it('sees a hand-written ownership predicate two directories down', () => {
    withPlantedTree((dir) => {
      const handWritten = sourceFilesUnder(dir)
        .flatMap((f) => declarationsIn(dir, f))
        .filter((d) => OWNERSHIP_COLUMN.test(d.body))
        .map((d) => d.id);
      expect(handWritten).toEqual(['day/rows/predicate.ts#handRolled']);
    });
  });
});
