import { readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { excludedActionNames } from '@/app/p/[profileId]/mutating-actions';

import { EXCLUDED_ACTIONS } from './action-pins';
import {
  matrixTestFileFor,
  MUTATING_ACTIONS,
  REGISTRY_EXPORT,
  REGISTRY_SHARDS,
  registryFileFor,
  registryFilesOnDisk,
} from './action-registry';
import {
  CODE_EXT,
  lineOf,
  pathTo,
  REPO_DIR,
  resolveFrom,
  runtimeClosure,
  TEST_FILE,
  trackedAll,
  unwrapExpression,
} from './import-graph';
import {
  code,
  exportedActionNames,
  serverActionModules,
  USE_SERVER_RE,
  WEB_DIR,
} from './source-scan';

/**
 * 🔴 **Every Server Action module really runs the boundary matrix** (DX-21,
 * docs/plans/dx-21-action-checker.md, section 3). The other half is
 * `.github/scripts/check-server-actions.mjs`. That script FORBIDS on raw text, where matching too
 * much is safe. The rules here REQUIRE something, where matching too much is not: a call in a comment
 * or under an `if` must not count. So they read the compiler's syntax tree.
 *
 * Each rule is a function of (path, text) that answers its findings, so the fixtures at the end of
 * each `describe` go through the code the real tree goes through. Paths are repo-relative.
 */

const LIST_FILE = 'apps/web/test/server-actions.json';
const LIST: { modules: Record<string, { imports: string[] }> } = JSON.parse(
  readFileSync(join(REPO_DIR, LIST_FILE), 'utf8'),
);
const MODULES = Object.keys(LIST.modules);

const MATRIX = 'describeActionMatrices';
const MATRIX_SPEC = '@/test/action-matrix';
const ENTRY_CHECK = 'apps/web/app/p/mutation-entry.ts';

const read = (path: string) => readFileSync(join(REPO_DIR, path), 'utf8');
const parse = (path: string, text: string) =>
  ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
/** `a/x-actions.ts` → `./x-actions`: how the test beside a module names it. */
const sibling = (path: string) => `./${basename(path).replace(/\.tsx?$/, '')}`;

const isExported = (s: ts.Statement) =>
  ts.canHaveModifiers(s) &&
  !!ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

/** Every value name a file exports, whatever the form; a form with no name to read gives its text. */
function exportedNames(path: string, text: string): string[] {
  const sf = parse(path, text);
  return sf.statements.flatMap((s) => {
    if (ts.isTypeAliasDeclaration(s) || ts.isInterfaceDeclaration(s)) return [];
    if (isExported(s)) return [(ts.isFunctionDeclaration(s) && s.name?.text) || s.getText(sf)];
    return ts.isExportDeclaration(s) || ts.isExportAssignment(s) ? [s.getText(sf)] : [];
  });
}

/** What is wrong with the matrix call in a module's test. `module` is the module's own path. */
function matrixCallFindings(module: string, text: string): string[] {
  const sf = parse(matrixTestFileFor(module), text);
  /** Local name → how it was imported: `<specifier> <imported name, or *>`. */
  const imported = new Map<string, string>();
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier)) continue;
    const bindings = s.importClause?.namedBindings;
    if (!bindings) continue;
    if (ts.isNamespaceImport(bindings))
      imported.set(bindings.name.text, `${s.moduleSpecifier.text} *`);
    else
      for (const e of bindings.elements)
        imported.set(e.name.text, `${s.moduleSpecifier.text} ${(e.propertyName ?? e.name).text}`);
  }
  const calls = sf.statements.flatMap((s) =>
    ts.isExpressionStatement(s) &&
    ts.isCallExpression(s.expression) &&
    ts.isIdentifier(s.expression.expression) &&
    s.expression.expression.text === MATRIX
      ? [s.expression]
      : [],
  );
  if (imported.get(MATRIX) !== `${MATRIX_SPEC} ${MATRIX}`)
    return [`must import ${MATRIX}, under that name, from '${MATRIX_SPEC}'`];
  const [call] = calls;
  if (!call || calls.length > 1)
    return [`must call ${MATRIX} in exactly one top-level statement; found ${calls.length}`];
  const [options] = call.arguments;
  if (!options || call.arguments.length !== 1 || !ts.isObjectLiteralExpression(options))
    return [`must pass ${MATRIX} one object literal`];

  const values = new Map<string, ts.Expression>();
  for (const p of options.properties) {
    const value = ts.isPropertyAssignment(p)
      ? p.initializer
      : ts.isShorthandPropertyAssignment(p)
        ? p.name
        : null;
    // A spread or a computed key can replace a property written beside it, so neither may stand here.
    if (!value || !p.name || !ts.isIdentifier(p.name) || values.has(p.name.text))
      return [`line ${lineOf(sf, p)}: every option must be written out, once, as \`name: value\``];
    values.set(p.name.text, value);
  }
  const from = (key: string) => {
    const value = values.get(key);
    return value && ts.isIdentifier(value) ? imported.get(value.text) : undefined;
  };
  const testFile = values.get('testFile');
  const findings: string[] = [];
  if (
    !testFile ||
    !ts.isPropertyAccessExpression(testFile) ||
    !ts.isMetaProperty(testFile.expression) ||
    testFile.name.text !== 'url'
  )
    findings.push('`testFile` must be `import.meta.url`');
  if (from('registry') !== `${sibling(registryFileFor(module))} ${REGISTRY_EXPORT}`)
    findings.push(`\`registry\` must be ${REGISTRY_EXPORT} from the registry beside the module`);
  if (from('module') !== `${sibling(module)} *`)
    findings.push('`module` must be the namespace import of the module');
  return findings;
}

const MOCKS = new Set(['mock', 'doMock', 'importMock']);
/** Every call to a property named like a vitest mock, with its first argument. */
function mockCalls(path: string, text: string): { line: number; arg: ts.Expression | undefined }[] {
  const sf = parse(path, text);
  const found: { line: number; arg: ts.Expression | undefined }[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const callee = unwrapExpression(n.expression);
      const name = ts.isPropertyAccessExpression(callee)
        ? callee.name.text
        : ts.isElementAccessExpression(callee) && ts.isStringLiteralLike(callee.argumentExpression)
          ? callee.argumentExpression.text
          : '';
      if (MOCKS.has(name)) found.push({ line: lineOf(sf, n), arg: n.arguments[0] });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

/**
 * The files whose replacement would hollow out the matrix: every literal path the verifier list names
 * under `apps/web` or `packages`, read from that list so the two cannot drift, and the ones a change to
 * which no longer waits for the maintainer (docs/plans/dx-narrow-verifier-list.md).
 */
const VERIFIER_FILES = [
  ...read('.github/verifier-paths')
    .split('\n')
    .filter((l) => /^(?:apps|packages)\//.test(l) && !l.includes('*')),
  'apps/web/app/p/[profileId]/mutating-actions.ts',
  'apps/web/tsconfig.json',
  'packages/shared/tsconfig.json',
  'packages/db/tsconfig.json',
];

/** The mocks in a module's test that replace part of the proof, or that cannot be read. */
function mockFindings(module: string, text: string): string[] {
  const test = matrixTestFileFor(module);
  const kept = new Set([module, registryFileFor(module), ENTRY_CHECK, ...VERIFIER_FILES]);
  return mockCalls(test, text).flatMap(({ line, arg }) => {
    if (!arg || !ts.isStringLiteral(arg))
      return [`line ${line}: mocks a path that is not a string`];
    const file = resolveFrom(arg.text, join(REPO_DIR, test));
    // Vite resolves spellings the compiler does not (`/app/…`, `…?query`), so a miss is not a pass.
    if (file === null) return [`line ${line}: mocks '${arg.text}', which names no file`];
    return kept.has(file) ? [`line ${line}: mocks ${file}, part of the proof`] : [];
  });
}

/** Where the database connection is built. `packages/db` exports only its index. */
const DATABASE = ['apps/web/lib/dal/db.ts', 'packages/db/src/index.ts'];
/** What opens a pool by itself, as written and as resolved. */
const POOL_SPEC = /^(?:pg|drizzle-orm\/node-postgres)(?:\/|$)/;
const POOL_FILE = /(?:^|\/)node_modules\/(?:(?:@types\/)?pg|drizzle-orm\/node-postgres)\//;

/** How `root` reaches a database at run time, and what in that walk could not be followed. */
function databaseFindings(root: string, texts: Readonly<Record<string, string>> = {}): string[] {
  const pools: string[] = [];
  const { reached, blind } = runtimeClosure([root], {
    texts,
    edge: (ref, from) => {
      if (ref.typeOnly || ref.kind === 'type') return 'skip';
      if (POOL_SPEC.test(ref.spec ?? '') || POOL_FILE.test(ref.resolved ?? '')) {
        pools.push(`${from.file}:${ref.line} imports '${ref.spec}', which opens a pool`);
        return 'skip';
      }
      // Unresolved and ours, or computed: `blind` already holds it. A built-in has nothing to follow.
      if (ref.resolved === null) return 'skip';
      return ref.resolved.includes('node_modules/') || !CODE_EXT.test(ref.resolved)
        ? 'skip'
        : 'follow';
    },
  });
  return [
    ...reached.filter((r) => DATABASE.includes(r.file)).map((r) => `reaches ${pathTo(r)}`),
    ...pools,
    ...blind.map((b) => `cannot be followed: ${b}`),
  ];
}

/** The findings for one pinned specifier of one module. */
function helperFindings(module: string, spec: string): string[] {
  if (spec.startsWith('node:')) return []; // a Node built-in has nothing to follow
  const root = resolveFrom(spec, join(REPO_DIR, module));
  // Before the `node_modules` line below: a driver the module imports itself is a package too.
  if (POOL_SPEC.test(spec) || POOL_FILE.test(root ?? '')) return [`'${spec}' opens a pool`];
  if (root === null) return [`'${spec}' names no file`];
  return root.includes('node_modules/') ? [] : databaseFindings(root);
}

// ── The list and the registries ──────────────────────────────────────────────────────────────────

/**
 * 🔴 **The registry matches EVERY Server Action module on disk (WP-1).** A binding is a type error to
 * forget, so a matrix cannot skip an action IN its registry. This closes the other direction: an
 * action exported by a module and never registered would face no unauthenticated, rate-limit,
 * wrong-household, bad-body or replay test at all, and nothing else would say so.
 *
 * It reads each module's SOURCE, never its exports: importing a module here would run the app.
 * Moved from `app/p/[profileId]/actions.test.ts` (DX-21): feature PRs edit that file, so it cannot be
 * a verifier path, and this one is.
 */
describe('the registry matches every Server Action module on disk (WP-1)', () => {
  const modules = serverActionModules();

  it('the scan finds at least one module, so nothing below is vacuous', () => {
    expect(modules.length).toBeGreaterThan(0);
  });

  it('every scanned module really carries the directive', () => {
    for (const m of modules) expect(USE_SERVER_RE.test(code(m))).toBe(true);
  });

  /**
   * Both ways, so a module outside `apps/web`, or in a file type the scan skips, is red even when it
   * is listed: the matrix would never see it.
   */
  it('the pinned modules are exactly the scanned ones', () => {
    const scanned = modules.map((m) => `apps/web/${relative(WEB_DIR, m)}`);
    expect([...MODULES].sort(), LIST_FILE).toEqual(scanned.sort());
  });

  it('the exported actions across all modules are exactly the registry keys', () => {
    const onDisk = modules.flatMap((m) => exportedActionNames(m)).sort();
    expect(onDisk).toEqual(Object.keys(MUTATING_ACTIONS).sort());
  });

  it('the detector is not vacuous — it finds a name that is really there', () => {
    expect(modules.flatMap((m) => exportedActionNames(m))).toContain('logBodyweightAction');
  });

  /**
   * ⚠️ Pinned EMPTY, the `ALLOWLIST` idiom. Exclusion is a member of the registry union, so a
   * household-addressed action cannot be excluded as a matter of type — but nothing stops a
   * `profile` one being excused, so the list is asserted rather than assumed. Every future entry is
   * an edit to this line, read by a human.
   */
  it('no action is excluded from the matrices', () => {
    expect(excludedActionNames(MUTATING_ACTIONS)).toEqual(EXCLUDED_ACTIONS);
  });

  /**
   * A name exported by two modules would make the registry ambiguous and silently drop one from the
   * sorted equality above. Cheap to pin, impossible to debug if it ever happens.
   */
  it('no action name is exported by two modules', () => {
    const names = modules.flatMap((m) => exportedActionNames(m));
    expect(names.length).toBe(new Set(names).size);
  });

  /**
   * The same hazard on the registry side, new with the merge: `MUTATING_ACTIONS` is a plain
   * `Object.assign` of the modules' registries, so a name two registries both carry would collapse
   * to one entry, the later one's refusal and scope winning without a word.
   */
  it('no action name is registered by two modules', () => {
    const counted = REGISTRY_SHARDS.reduce((n, s) => n + Object.keys(s.registry ?? {}).length, 0);
    expect(counted).toBe(Object.keys(MUTATING_ACTIONS).length);
  });

  it('the shards are the scanned modules, one for one', () => {
    expect(REGISTRY_SHARDS.map((s) => join(WEB_DIR, s.module)).sort()).toEqual([...modules].sort());
    expect(REGISTRY_SHARDS.length).toBeGreaterThan(1);
  });

  it('every module has its registry file beside it, exporting ACTION_REGISTRY', () => {
    expect(
      REGISTRY_SHARDS.filter((s) => s.registry === null).map((s) => s.registryFile),
      'a Server Action module with no registry: add this file beside it, exporting ' +
        '`ACTION_REGISTRY` (the rule is in app/p/[profileId]/mutating-actions.ts)',
    ).toEqual([]);
  });

  it('no registry file is left without a module (it would register nothing, silently)', () => {
    const expected = new Set(REGISTRY_SHARDS.map((s) => s.registryFile));
    expect(registryFilesOnDisk().length).toBeGreaterThan(1);
    expect(registryFilesOnDisk().filter((f) => !expected.has(f))).toEqual([]);
  });

  /**
   * The compiler's names, not the text scan's: an export the scan cannot see would be missing from
   * both sides of the equality above, and pass it.
   */
  it.each(REGISTRY_SHARDS.map((s) => [s.module, s] as const))(
    '%s — the names the compiler sees exported are its registry’s keys',
    (module, shard) => {
      const path = `apps/web/${module}`;
      expect(exportedNames(path, read(path)).sort()).toEqual(
        Object.keys(shard.registry ?? {}).sort(),
      );
    },
  );

  it.each([
    ['after a comment on its line', '/** Saves. */ export async function b() {}', 'b'],
    ['as a const', 'export const b = async () => {};', 'export const b = async () => {};'],
    ['under another name', 'export { a as b };', 'export { a as b };'],
    ['as the default', 'export default a;', 'export default a;'],
    ['by a star', "export * from './b';", "export * from './b';"],
  ])('reads an action exported %s', (_how, line, name) => {
    const text = `export type T = 1;\nexport interface I {}\nexport async function a() {}\n${line}\n`;
    expect(exportedNames('apps/web/app/x-actions.ts', text)).toEqual(['a', name]);
  });
});

// ── The call ─────────────────────────────────────────────────────────────────────────────────────

describe('each module’s own test runs the matrix over it', () => {
  /**
   * 🔴 An action in a registry is driven only if its module's test calls the matrix, and no assertion
   * can see another file's tests run. So the test is read: a missing file throws here, by its path.
   */
  it.each(MODULES)('%s', (module) => {
    expect(matrixCallFindings(module, read(matrixTestFileFor(module)))).toEqual([]);
  });

  const IMPORTS = [
    "import { describeActionMatrices } from '@/test/action-matrix';",
    "import * as actions from './x-actions';",
    "import { ACTION_REGISTRY } from './x-actions.registry';",
  ].join('\n');
  const OPTIONS = 'testFile: import.meta.url, registry: ACTION_REGISTRY, module: actions';
  const CALL = `describeActionMatrices({ ${OPTIONS} });`;
  const findings = (text: string) => matrixCallFindings('apps/web/app/x-actions.ts', text);

  it('accepts the call as it should be written', () => {
    expect(findings(`${IMPORTS}\n${CALL}`)).toEqual([]);
  });

  const NOT_ONCE = /exactly one top-level statement/;
  const NOT_IMPORTED = /must import describeActionMatrices/;
  const WRITTEN_OUT = /every option must be written out/;
  const without = (from: string, to: string) => `${IMPORTS}\n${CALL}`.replace(from, to);
  it.each([
    ['commented out', `${IMPORTS}\n// ${CALL}`, NOT_ONCE],
    ['in a string', `${IMPORTS}\nconst s = '${CALL}';`, NOT_ONCE],
    ['under an if', `${IMPORTS}\nif (false) ${CALL}`, NOT_ONCE],
    ['in a skipped describe', `${IMPORTS}\ndescribe.skip('x', () => { ${CALL} });`, NOT_ONCE],
    ['behind an operator', `${IMPORTS}\nfalse && ${CALL}`, NOT_ONCE],
    ['made twice', `${IMPORTS}\n${CALL}\n${CALL}`, NOT_ONCE],
    ['not imported', CALL, NOT_IMPORTED],
    [
      'aliased',
      without('{ describeActionMatrices }', '{ describeMatrixRows as describeActionMatrices }'),
      NOT_IMPORTED,
    ],
    ['imported from another path', without('@/test/action-matrix', './matrix'), NOT_IMPORTED],
    ['handed a variable', `${IMPORTS}\ndescribeActionMatrices(options);`, /one object literal/],
    ['with a spread', without('module: actions', 'module: actions, ...rest'), WRITTEN_OUT],
    ['with a computed key', without('module:', '[key]: other, module:'), WRITTEN_OUT],
    ['with a repeated key', without('module: actions', 'module: actions, module: b'), WRITTEN_OUT],
    ['with another testFile', without('import.meta.url', "'x.test.ts'"), /`testFile` must be/],
    ['with no testFile', without('testFile: import.meta.url, ', ''), /`testFile` must be/],
    [
      'with a registry of its own',
      without('registry: ACTION_REGISTRY', 'registry: {}'),
      /`registry`/,
    ],
    [
      'with another registry',
      without('./x-actions.registry', './y-actions.registry'),
      /`registry`/,
    ],
    ['with another module', without("'./x-actions'", "'./y-actions'"), /`module` must be/],
    [
      'with a module built by hand',
      without('module: actions', 'module: { a }'),
      /`module` must be/,
    ],
  ])('refuses one %s', (_how, text, reason) => {
    const found = findings(text);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(reason);
  });
});

// ── The mocks ────────────────────────────────────────────────────────────────────────────────────

describe('no test replaces part of the proof with a mock', () => {
  it('every literal path the verifier list names is a file, and the matrix is one of them', () => {
    const tracked = new Set(trackedAll());
    expect(VERIFIER_FILES.filter((f) => !tracked.has(f))).toEqual([]);
    expect(VERIFIER_FILES).toContain('apps/web/test/action-matrix.ts');
    expect(tracked.has(ENTRY_CHECK)).toBe(true);
  });

  it.each(MODULES)('%s', (module) => {
    const text = read(matrixTestFileFor(module));
    expect(mockCalls(module, text).length).toBeGreaterThan(0);
    expect(mockFindings(module, text)).toEqual([]);
  });

  /** A mock in an imported helper would be read by no rule above. Only docblocks name one today. */
  it('no file but a test makes a mock call', () => {
    const helpers = trackedAll().filter((f) => CODE_EXT.test(f) && !TEST_FILE.test(f));
    expect(helpers.length).toBeGreaterThan(100);
    const calls = helpers.flatMap((f) => {
      const text = read(f);
      return /mock/i.test(text) ? mockCalls(f, text).map(({ line }) => `${f}:${line}`) : [];
    });
    expect(calls).toEqual([]);
  });

  const findings = (text: string) => mockFindings('apps/web/app/setup-actions.ts', text);
  it('leaves the mocks a module’s test needs', () => {
    expect(findings("vi.mock('@/lib/dal/profiles'); vi.mock('next/cache', () => ({}));")).toEqual(
      [],
    );
    expect(findings("fn.mock.calls[0]; vi.mocked(fn); // vi.mock('./setup-actions')")).toEqual([]);
  });
  it.each([
    ['the module', "vi.mock('./setup-actions')", /setup-actions\.ts, part/],
    ['its registry', "vi.mock('./setup-actions.registry')", /registry\.ts, part/],
    [
      'the entry check',
      "vi.mock('@/app/p/mutation-entry', () => ({}))",
      /mutation-entry\.ts, part/,
    ],
    [
      'the entry check by another path',
      "vi.mock('./p/mutation-entry')",
      /mutation-entry\.ts, part/,
    ],
    ['a matrix file', "vi.mock('@/test/action-matrix')", /action-matrix\.ts, part/],
    ['the module, later', "vi.doMock('./setup-actions')", /setup-actions\.ts, part/],
    [
      'the module, by importMock',
      "await vi.importMock('./setup-actions')",
      /setup-actions\.ts, part/,
    ],
    ['the module, by a quoted name', "vi['mock']('./setup-actions')", /setup-actions\.ts, part/],
    ['the module, in parentheses', "(vi.mock)('./setup-actions')", /setup-actions\.ts, part/],
    ['a path in a variable', 'vi.mock(path)', /not a string/],
    ['a path as an import', "vi.mock(import('./setup-actions'))", /not a string/],
    ['a path from the root', "vi.mock('/app/setup-actions.ts')", /names no file/],
    ['a path with a query', "vi.mock('./setup-actions?x')", /names no file/],
  ])('refuses a mock of %s', (_what, text, reason) => {
    const found = findings(text);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(reason);
  });
});

// ── The helpers ──────────────────────────────────────────────────────────────────────────────────

describe('what a module imports outside the data layer never reaches the database', () => {
  it.each(MODULES.flatMap((m) => LIST.modules[m]!.imports.map((spec) => [m, spec] as const)))(
    '%s → %s',
    (module, spec) => {
      expect(helperFindings(module, spec)).toEqual([]);
    },
  );

  it('the walk is not broken: a data-layer import does reach both database files', () => {
    const found = helperFindings('apps/web/app/setup-actions.ts', '@/lib/dal/setup/setup').join();
    for (const file of DATABASE) expect(found).toContain(file);
  });

  it.each([
    'pg',
    'pg/lib/client',
    'drizzle-orm/node-postgres',
    '../../../packages/db/node_modules/drizzle-orm/node-postgres',
  ])('refuses a module that imports %s itself', (spec) => {
    expect(helperFindings('apps/web/app/setup-actions.ts', spec)).toEqual([
      `'${spec}' opens a pool`,
    ]);
  });

  const HELPER = 'apps/web/lib/fixture-helper.ts';
  const NEXT = 'apps/web/lib/constants.ts';
  it.each([
    ['one that reaches db.ts', "import { x } from '@/lib/dal/db';", /lib\/dal\/db\.ts/],
    [
      'one that reaches the package',
      "import { x } from '@mat-plan/db';",
      /packages\/db\/src\/index/,
    ],
    ['one that re-exports it', "export { x } from '@mat-plan/db';", /packages\/db\/src\/index/],
    ['one that loads it later', "await import('@mat-plan/db');", /packages\/db\/src\/index/],
    ['one that requires it', "require('@mat-plan/db');", /packages\/db\/src\/index/],
    ['one that imports pg', "import pg from 'pg';", /opens a pool/],
    ['one that imports inside pg', "import Client from 'pg/lib/client';", /opens a pool/],
    ['one that imports the driver', "import { drizzle } from 'drizzle-orm/node-postgres';", /pool/],
    ['one with a computed import', 'await import(path);', /cannot be followed/],
    ['one with a path to nothing', "import { x } from './nothing-here';", /cannot be followed/],
  ])('refuses %s', (_what, text, reason) => {
    expect(databaseFindings(HELPER, { [HELPER]: text }).join('\n')).toMatch(reason);
    // And one import further away, where the specifier itself says nothing.
    const texts = { [HELPER]: "import { y } from '@/lib/constants';", [NEXT]: text };
    expect(databaseFindings(HELPER, texts).join('\n')).toMatch(reason);
  });

  it('leaves a type import, a built-in and a package alone', () => {
    const text =
      "import type { Pool } from 'pg';\nimport type { Db } from '@mat-plan/db';\n" +
      "import { join } from 'node:path';\nimport { z } from 'zod';\n";
    expect(databaseFindings(HELPER, { [HELPER]: text })).toEqual([]);
  });
});
