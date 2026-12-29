import { globSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as values from '@mat-plan/shared/values';

import {
  CODE_EXT,
  importsOf,
  isRuntimeEdge,
  originsOf,
  pathTo,
  REPO_DIR,
  runtimeClosure,
  STOP,
  type ImportRef,
  type Reached,
} from './import-graph';

/**
 * 🔴 **The client code of the seven lightest routes never loads zod**
 * (docs/plans/td-bundle-zod-free-client.md).
 *
 * Every route's layout renders `theme-provider.tsx`, a client component that imports
 * `lib/constants.ts`. When `constants.ts` took five values from the `@mat-plan/shared` barrel, every
 * route's first load carried zod (112 KB) and the barrel (48 KB), because the barrel modules those
 * values live in make top-level `z.enum` / `z.object` calls a bundler cannot drop. The values now
 * come from `@mat-plan/shared/values`, whose modules import no zod. This guard keeps it that way.
 *
 * - **Roots:** the server files of `/`, `/privacy`, `/_not-found`, `/design/tokens`, `/p`,
 *   `/settings` and `/sign-in` (each Next special file in each route's directory chain: `layout`,
 *   `page`, `loading`, `error`, `not-found`, …), plus the shell
 *   (`components/layout/app-shell.tsx`). The list is checked against the disk, so a new
 *   `loading.tsx` on one of these routes fails until it is listed. The routes past the picker load
 *   zod on purpose, for their forms, so they are not roots. `/settings` is the exception: its forms
 *   post to Server Actions and parse nothing in the browser. It stopped loading zod when
 *   `packages/shared` declared `sideEffects: false` (2026-12-01), and joined the roots on
 *   2026-12-04, so that a barrel import of a value from a zod module is named here rather than
 *   found as a bundle-gate row.
 * - **The walk** (`runtimeClosure`, `./import-graph`): every runtime edge (`static`, `re-export`,
 *   `star`, `require`). From the first `'use client'` module on, everything reached is client code,
 *   `packages/shared` included. It stops at a `'use server'` module, which a client imports as
 *   references. Third-party code is not walked: a package that loads zod itself is not seen here.
 * - **The rule:** no client edge to zod, by specifier (`zod`, `zod/…`) or by the file it resolves
 *   to. A `dynamic` import in the client graph is refused too (its target would ship in a lazy
 *   chunk this guard does not price), except those in `ALLOWED_DYNAMIC`, which are walked like any
 *   other edge; and so is anything the walk cannot follow.
 *
 * An inline `import { type A }` counts as a runtime edge. TypeScript erases it today only because
 * `verbatimModuleSyntax` is off; a type comes through a clause-level `import type { A }`.
 */

const WEB = 'apps/web/';
const ROOTS = [
  'app/layout.tsx',
  'app/page.tsx',
  'app/error.tsx',
  'app/not-found.tsx',
  'app/privacy/page.tsx',
  'app/design/layout.tsx',
  'app/design/tokens/page.tsx',
  'app/p/layout.tsx',
  'app/p/page.tsx',
  'app/p/loading.tsx',
  'app/settings/layout.tsx',
  'app/settings/loading.tsx',
  'app/settings/page.tsx',
  'app/sign-in/layout.tsx',
  'app/sign-in/[[...rest]]/page.tsx',
  'components/layout/app-shell.tsx',
].map((f) => `${WEB}${f}`);

/** The seven routes. `/_not-found` is Next's own: it renders from `app/` (its `layout`, `not-found`). */
const ROUTES = [
  '/',
  '/privacy',
  '/_not-found',
  '/design/tokens',
  '/p',
  '/settings',
  '/sign-in/[[...rest]]',
];
/** The files Next renders for a route from each directory in its chain. */
const SPECIAL_FILE =
  /^(?:layout|template|page|loading|error|not-found|global-error|default)\.(?:ts|tsx|js|jsx)$/;
const ROUTE_GROUP = /^\(.+\)$/;

/**
 * The directory under `app/` (relative, `''` for `app/` itself) whose segments, route groups dropped,
 * are `route`'s, and which holds a `page` file. Throws when none or several match, so a moved route
 * fails here rather than walking nothing.
 */
function routeDir(route: string): string {
  if (route === '/_not-found') return '';
  const want = route.split('/').filter(Boolean);
  const path = want.join('/');
  const found: string[] = [];
  const visit = (dir: string[]) => {
    const entries = readdirSync(join(REPO_DIR, WEB, 'app', ...dir), { withFileTypes: true });
    const segs = dir.filter((d) => !ROUTE_GROUP.test(d));
    if (
      segs.join('/') === path &&
      entries.some((e) => e.isFile() && /^page\.(?:ts|tsx|js|jsx)$/.test(e.name))
    )
      found.push(dir.join('/'));
    for (const e of entries)
      if (e.isDirectory() && (ROUTE_GROUP.test(e.name) || e.name === want[segs.length]))
        visit([...dir, e.name]);
  };
  visit([]);
  if (found.length !== 1) throw new Error(`${route}: ${found.length} directories hold its page`);
  return found[0]!;
}

/** Every special file in each route's chain (`app/` down to its directory), plus the shell. */
function rootsOnDisk(): string[] {
  const out = new Set([`${WEB}components/layout/app-shell.tsx`]);
  for (const route of ROUTES) {
    const dir = routeDir(route).split('/').filter(Boolean);
    for (let i = 0; i <= dir.length; i++) {
      const at = ['app', ...dir.slice(0, i)].join('/');
      // `cwd`, not the pattern, carries the path: `[[...rest]]` would be read as a glob class.
      for (const f of globSync('*', { cwd: join(REPO_DIR, WEB, at) }))
        if (SPECIAL_FILE.test(f)) out.add(`${WEB}${at}/${f}`);
    }
  }
  return [...out].sort();
}

const THIRD_PARTY = /(?:^|\/)node_modules\//;
const ZOD_SPEC = /^zod(?:\/|$)/;
/** zod's own files, however installed: `node_modules/zod/…` or pnpm's `.pnpm/zod@x/node_modules/zod/…`. */
const ZOD_FILE = /(?:^|\/)node_modules\/zod\//;
const isZod = (i: ImportRef) =>
  (i.spec !== null && ZOD_SPEC.test(i.spec)) || (i.resolved !== null && ZOD_FILE.test(i.resolved));

const ZOD_HINT =
  'usually a value import from the `@mat-plan/shared` barrel; import it from ' +
  '`@mat-plan/shared/values` (types: `import type`)';

/** Code a page loads on a tap, by the one file that may ask for it. */
const ALLOWED_DYNAMIC: Readonly<Record<string, string>> = {
  // Restore's weight check (chunk 9 plan P10): over Settings' size budget if it loads with the page.
  [`${WEB}app/settings/load-restore-check.ts`]: './restore-check',
};

type Side = 'server' | 'client';

/** The client graph under `roots`, and every way it breaks the rule. `texts`: fixture file texts. */
function clientGraph(roots: readonly string[], texts: Readonly<Record<string, string>> = {}) {
  const violations: string[] = [];
  /** Each file an import was followed from: `reached` keeps only the first chain to a file. */
  const followedFrom = new Set<string>();
  const { reached, blind } = runtimeClosure<Side>(roots, {
    initial: 'server',
    texts,
    enter: (side, graph) => (graph.server ? STOP : graph.client ? 'client' : side),
    edge: (i, from) => {
      if (!isRuntimeEdge(i)) return 'skip';
      const at = `${pathTo(from)}:${i.line}`;
      if (from.state === 'client') {
        if (isZod(i)) violations.push(`${at} → zod ('${i.spec}'): ${ZOD_HINT}`);
        if (i.kind === 'dynamic' && (i.spec === null || ALLOWED_DYNAMIC[from.file] !== i.spec))
          violations.push(`${at} → dynamic import(${i.spec === null ? '…' : `'${i.spec}'`})`);
      }
      const r = i.resolved;
      if (r === null || THIRD_PARTY.test(r) || !CODE_EXT.test(r)) return 'skip';
      followedFrom.add(from.file);
      return 'follow';
    },
  });
  const client = reached.filter((r) => r.state === 'client');
  /** Where the client graph begins: each client module reached from a server one, or a root. */
  const seeds = client.filter((r) => r.via === null || r.via.state === 'server');
  const clientFiles = new Set(client.map((r) => r.file));
  return { violations, blind, client: clientFiles, seeds, reached, followedFrom };
}

/** The roots the walk followed no edge from: a root with no first-party runtime import checks nothing. */
const rootsWithoutEdges = (g: ReturnType<typeof clientGraph>, roots: readonly string[]) =>
  roots.filter((root) => !g.followedFrom.has(root));

let walked: ReturnType<typeof clientGraph> | undefined;
/** The real routes' client graph, walked once and only by a test that runs. */
const real = () => (walked ??= clientGraph(ROOTS));
const files = (rs: readonly Reached<Side>[]) => rs.map((r) => r.file);

describe('the seven light routes load no zod in the client (td bundle zod-free client)', () => {
  it('no client edge reaches zod, and no dynamic import', () => {
    expect(real().violations, ZOD_HINT).toEqual([]);
  });

  it('each allowed dynamic import is used, and walked (anti-vacuity)', () => {
    expect([...real().client]).toEqual(
      expect.arrayContaining([
        ...Object.keys(ALLOWED_DYNAMIC),
        `${WEB}app/settings/restore-check.tsx`,
        `${WEB}components/weights-check/weights-to-check.tsx`,
      ]),
    );
  });

  it('the walk followed every first-party import (fails closed)', () => {
    expect(real().blind).toEqual([]);
  });

  it('ROOTS is every special file of the seven routes on disk, plus the shell', () => {
    expect(
      [...ROOTS].sort(),
      'a route file was added or removed under one of the seven routes: list it in ROOTS (or drop it), so the guard walks what Next renders',
    ).toEqual(rootsOnDisk());
  });

  it('every root follows at least one first-party import (anti-vacuity)', () => {
    // Each root renders the shell, a layout or a shared component today. A root with no edge walks
    // nothing, so a guard rooted at it is vacuous; if one ever has none, that is worth a look.
    expect(rootsWithoutEdges(real(), ROOTS)).toEqual([]);
  });

  it('the client graph starts where every route loads the shared values (anti-vacuity)', () => {
    expect(files(real().seeds)).toEqual(
      expect.arrayContaining([
        `${WEB}components/theme/theme-provider.tsx`,
        `${WEB}components/layout/site-footer.tsx`,
        `${WEB}components/layout/nav-rail-memory.tsx`,
      ]),
    );
    expect([...real().client]).toEqual(
      expect.arrayContaining([`${WEB}lib/constants.ts`, 'packages/shared/src/values.ts']),
    );
  });
});

describe('what the walk catches (fixtures)', () => {
  // Real paths, read as fixture text: the resolver checks the disk, so a fixture must sit where a file
  // is. Nothing here writes to them.
  const SERVER = `${WEB}app/privacy/page.tsx`;
  const CLIENT = `${WEB}components/layout/site-footer.tsx`;
  const ACTIONS = `${WEB}app/p/profile-actions.ts`;
  /** The graph of one client fixture file, rooted at a server page that renders it. */
  const graphOf = (body: string) =>
    clientGraph([SERVER], {
      [SERVER]:
        "import { SiteFooter } from '@/components/layout/site-footer';\nexport default SiteFooter;\n",
      [CLIENT]: `'use client';\n${body}\n`,
    });
  const caught = (body: string) => graphOf(body).violations;
  /** No violation, and the walk reached `file`: an import that resolves to nothing has none either. */
  const cleanThrough = (file: string, body: string) => {
    const { violations, blind, client } = graphOf(body);
    expect({ violations, blind }).toEqual({ violations: [], blind: [] });
    expect([...client]).toContain(file);
  };
  /** Every violation runs from the server root through the fixture; one ends at `enums.ts`'s zod. */
  const throughEnums = (found: string[]) => {
    expect(found.length).toBeGreaterThan(0);
    for (const v of found) expect(v.startsWith(`${SERVER}:1 → ${CLIENT}:2 → `), v).toBe(true);
    expect(found).toContainEqual(
      expect.stringMatching(/packages\/shared\/src\/enums\.ts:1 → zod \('zod'\): usually/),
    );
  };

  it('a clause-level `import type` from the barrel is no edge', () => {
    expect(caught("import type { ProfileKind } from '@mat-plan/shared';")).toEqual([]);
  });

  it('the values subpath is clean', () => {
    cleanThrough(
      'packages/shared/src/values.ts',
      "import { PROFILE_KIND_LABELS } from '@mat-plan/shared/values';",
    );
  });

  it('what the lists of weights to check need is clean, through the values subpath', () => {
    const body =
      "import { isoDayDiff, keptProgramWeight, quantityText, SURE_GRACE_MS } from '@mat-plan/shared/values';";
    const files = [
      'iso-day-diff',
      'program/kept-weights',
      'program/limits',
      'program/quantity-text',
      'soft-notes',
    ];
    for (const file of files) cleanThrough(`packages/shared/src/${file}.ts`, body);
  });

  it('the kept weights’ form subpath is clean', () => {
    cleanThrough(
      'packages/shared/src/program/kept-weights-form.ts',
      "import { KEPT_WEIGHTS_FIELD } from '@mat-plan/shared/program/kept-weights-form';",
    );
  });

  it('an inline `type` import from the barrel is a runtime edge', () => {
    throughEnums(caught("import { type ProfileKind } from '@mat-plan/shared';"));
  });

  it('a namespace import of the barrel', () => {
    throughEnums(caught("import * as shared from '@mat-plan/shared';"));
  });

  it('a re-export from the barrel', () => {
    throughEnums(caught("export { PROFILE_KINDS } from '@mat-plan/shared';"));
  });

  it('a relative deep path into packages/shared/src/enums.ts', () => {
    const found = caught("import { PROFILE_KINDS } from '../../../../packages/shared/src/enums';");
    expect(found).toEqual([
      `${SERVER}:1 → ${CLIENT}:2 → packages/shared/src/enums.ts:1 → zod ('zod'): ${ZOD_HINT}`,
    ]);
  });

  it('a zod-carrying subpath', () => {
    const found = caught(
      "import { prescribedText } from '@mat-plan/shared/program/prescribed-text';",
    );
    expect(found.length).toBeGreaterThan(0);
    for (const v of found) expect(v).toMatch(/ → zod \('zod'\): usually/);
  });

  it('zod itself, by specifier', () => {
    expect(caught("import { z } from 'zod/mini';")).toEqual([
      `${SERVER}:1 → ${CLIENT}:2 → zod ('zod/mini'): ${ZOD_HINT}`,
    ]);
  });

  it('an import() in the client graph', () => {
    expect(caught("export const load = () => import('@mat-plan/shared/values');")).toEqual([
      `${SERVER}:1 → ${CLIENT}:2 → dynamic import('@mat-plan/shared/values')`,
    ]);
  });

  it('a root whose text has no import follows no edge (the roots check can fail)', () => {
    const root = `${WEB}app/p/loading.tsx`;
    expect(rootsWithoutEdges(clientGraph(ROOTS, { [root]: '' }), ROOTS)).toEqual([root]);
  });

  it('the server side may load the barrel; a `use server` module stops the walk', () => {
    const found = clientGraph([SERVER], {
      [SERVER]:
        "import { PROFILE_KINDS } from '@mat-plan/shared';\nimport { SiteFooter } from '@/components/layout/site-footer';\nexport default [SiteFooter, PROFILE_KINDS];\n",
      [CLIENT]:
        "'use client';\nimport { act } from '@/app/p/profile-actions';\nexport const SiteFooter = act;\n",
    });
    expect(found.violations).toEqual([]);
    expect(found.client.has(ACTIONS)).toBe(true); // reached, as references, and not walked
    expect(found.client.has('packages/shared/src/index.ts')).toBe(false);
  });
});

/**
 * 🔴 **Each value a client imports through `@mat-plan/shared/values` is defined once, in a zod-free
 * module** (plan § The change 4). The barrel re-exports them through their domain modules; a
 * re-declaration in a zod module (a second `PROFILE_KINDS` in `enums.ts`) keeps every `toBe` test
 * green, so this traces each name the subpath publishes, and the barrel's name of the same spelling,
 * to the file that defines it. The names are read from `values.ts`, not listed here.
 */
describe('the shared values have one definition, in a zod-free module', () => {
  const SHARED = 'packages/shared/src/';
  const BARREL = `${SHARED}index.ts`;
  const VALUES = `${SHARED}values.ts`;
  const memo = new Map();
  const published = [...originsOf(VALUES, {}, SHARED, memo)];
  /** Each zod edge `files` reach at run time, through their own imports too. */
  const zodEdges = (files: readonly string[]) =>
    runtimeClosure(files, {
      edge: (i) => {
        if (!isRuntimeEdge(i)) return 'skip';
        return isZod(i) ? { blind: `zod ('${i.spec}')` } : 'follow';
      },
    }).blind;

  it('the subpath publishes the values it was made for (anti-vacuity)', () => {
    expect(published.length).toBeGreaterThanOrEqual(9);
    expect(published.map(([name]) => name)).toEqual(
      expect.arrayContaining(['MAX_HOUSEHOLD_ATHLETES', 'PROFILE_KINDS', 'ACTIVITY_TYPE_KEYS']),
    );
  });

  // Named one by one: each name the subpath publishes is held to be zod-free below, but one dropped from
  // it is simply no longer checked. Settings will show these lists before a restore (chunk 9 plan P10).
  it.each([
    'isoDayDiff',
    'keptProgramWeight',
    'keptWeight',
    'MAX_KEPT_PROGRAM_PAIRS',
    'MAX_KEPT_PROGRAM_WEIGHTS',
    'quantityText',
    'SURE_GRACE_MS',
    'WEIGHT_OUTCOME',
  ])('the subpath publishes %s, which the lists of weights to check need', (name) => {
    expect(published.map(([each]) => each)).toContain(name);
    expect(values, 'published as a type only').toHaveProperty(name);
  });

  it.each(published)('%s, from the barrel and the subpath alike', (name, origin) => {
    expect(origin, `@mat-plan/shared/values' ${name}: its origin cannot be traced`).not.toBeNull();
    expect(
      originsOf(BARREL, {}, SHARED, memo).get(name),
      `the barrel's ${name}: defined somewhere else than the subpath's`,
    ).toEqual(origin);
    expect(zodEdges([origin!.file]), `${name} is defined in a module that loads zod`).toEqual([]);
  });

  it('the subpath imports no zod, even through the imports of the modules it loads', () => {
    expect(zodEdges([VALUES])).toEqual([]);
    expect(importsOf(join(REPO_DIR, 'packages/shared/src/catalog-seed.ts')).imports).toContainEqual(
      expect.objectContaining({ spec: './catalog-activity-types', typeOnly: true }),
    );
  });
});
