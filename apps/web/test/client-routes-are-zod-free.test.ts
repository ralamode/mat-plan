import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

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
 * 🔴 **The client code of the six lightest routes never loads zod** (docs/plans/td-bundle-zod-free-client.md).
 *
 * Every route's layout renders `theme-provider.tsx`, a client component that imports
 * `lib/constants.ts`. When `constants.ts` took five values from the `@mat-plan/shared` barrel, every
 * route's first load carried zod (112 KB) and the barrel (48 KB), because the barrel modules those
 * values live in make top-level `z.enum` / `z.object` calls a bundler cannot drop. The values now
 * come from `@mat-plan/shared/values`, whose modules import no zod. This guard keeps it that way.
 *
 * - **Roots:** the server files of `/`, `/privacy`, `/_not-found`, `/design/tokens`, `/p` and
 *   `/sign-in` (each layout in the chain, `page`, `loading`, `error`, `not-found`), plus the shell
 *   (`components/layout/app-shell.tsx`). The routes past the picker load zod on purpose, for their
 *   forms, so they are not roots.
 * - **The walk** (`runtimeClosure`, `./import-graph`): every runtime edge (`static`, `re-export`,
 *   `star`, `require`). From the first `'use client'` module on, everything reached is client code,
 *   `packages/shared` included. It stops at a `'use server'` module, which a client imports as
 *   references. Third-party code is not walked: a package that loads zod itself is not seen here.
 * - **The rule:** no client edge to zod, by specifier (`zod`, `zod/…`) or by the file it resolves
 *   to. A `dynamic` import in the client graph is refused too (its target would ship in a lazy
 *   chunk this guard does not price), and so is anything the walk cannot follow.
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
  'app/sign-in/layout.tsx',
  'app/sign-in/[[...rest]]/page.tsx',
  'components/layout/app-shell.tsx',
].map((f) => `${WEB}${f}`);

const THIRD_PARTY = /(?:^|\/)node_modules\//;
const ZOD_SPEC = /^zod(?:\/|$)/;
/** zod's own files, however installed: `node_modules/zod/…` or pnpm's `.pnpm/zod@x/node_modules/zod/…`. */
const ZOD_FILE = /(?:^|\/)node_modules\/zod\//;
const isZod = (i: ImportRef) =>
  (i.spec !== null && ZOD_SPEC.test(i.spec)) || (i.resolved !== null && ZOD_FILE.test(i.resolved));

const ZOD_HINT =
  'usually a value import from the `@mat-plan/shared` barrel; import it from ' +
  '`@mat-plan/shared/values` (types: `import type`)';

type Side = 'server' | 'client';

/** The client graph under `roots`, and every way it breaks the rule. `texts`: fixture file texts. */
function clientGraph(roots: readonly string[], texts: Readonly<Record<string, string>> = {}) {
  const violations: string[] = [];
  const { reached, blind } = runtimeClosure<Side>(roots, {
    initial: 'server',
    texts,
    enter: (side, graph) => (graph.server ? STOP : graph.client ? 'client' : side),
    edge: (i, from) => {
      if (!isRuntimeEdge(i)) return 'skip';
      const at = `${pathTo(from)}:${i.line}`;
      if (from.state === 'client') {
        if (isZod(i)) violations.push(`${at} → zod ('${i.spec}'): ${ZOD_HINT}`);
        if (i.kind === 'dynamic')
          violations.push(`${at} → dynamic import(${i.spec === null ? '…' : `'${i.spec}'`})`);
      }
      const r = i.resolved;
      if (r === null || THIRD_PARTY.test(r) || !CODE_EXT.test(r)) return 'skip';
      return 'follow';
    },
  });
  const client = reached.filter((r) => r.state === 'client');
  /** Where the client graph begins: each client module reached from a server one, or a root. */
  const seeds = client.filter((r) => r.via === null || r.via.state === 'server');
  return { violations, blind, client: new Set(client.map((r) => r.file)), seeds, reached };
}

let walked: ReturnType<typeof clientGraph> | undefined;
/** The real routes' client graph, walked once and only by a test that runs. */
const real = () => (walked ??= clientGraph(ROOTS));
const files = (rs: readonly Reached<Side>[]) => rs.map((r) => r.file);

describe('the six light routes load no zod in the client (td bundle zod-free client)', () => {
  it('no client edge reaches zod, and no dynamic import', () => {
    expect(real().violations, ZOD_HINT).toEqual([]);
  });

  it('the walk followed every first-party import (fails closed)', () => {
    expect(real().blind).toEqual([]);
  });

  it('every root exists and is walked (anti-vacuity)', () => {
    for (const root of ROOTS)
      expect(readFileSync(join(REPO_DIR, root), 'utf8').length).toBeGreaterThan(0);
    expect(
      new Set(
        real()
          .reached.filter((r) => r.via === null)
          .map((r) => r.file),
      ),
    ).toEqual(new Set(ROOTS));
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
  /** The violations of one client fixture file, rooted at a server page that renders it. */
  const caught = (body: string) =>
    clientGraph([SERVER], {
      [SERVER]:
        "import { SiteFooter } from '@/components/layout/site-footer';\nexport default SiteFooter;\n",
      [CLIENT]: `'use client';\n${body}\n`,
    }).violations;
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
    expect(caught("import { PROFILE_KIND_LABELS } from '@mat-plan/shared/values';")).toEqual([]);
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
 * green, so this traces each name the barrel publishes to the file that defines it.
 */
describe('the shared values have one definition, in a zod-free module', () => {
  const BARREL = 'packages/shared/src/index.ts';
  const ORIGINS: Record<string, string> = {
    MAX_HOUSEHOLD_ATHLETES: 'values.ts',
    PRACTICE_MINUTES_MIN: 'values.ts',
    PRACTICE_MINUTES_MAX: 'values.ts',
    PROFILE_KINDS: 'profile-kinds.ts',
    PROFILE_KIND: 'profile-kinds.ts',
    PROFILE_KIND_LABELS: 'profile-kinds.ts',
    ProfileKind: 'profile-kinds.ts',
    ACTIVITY_TYPE_KEYS: 'catalog-seed.ts',
    ActivityTypeKey: 'catalog-seed.ts',
  };
  const SHARED = 'packages/shared/src/';
  const memo = new Map();

  it.each(Object.entries(ORIGINS))('%s, from the barrel and the subpath alike', (name, file) => {
    const want = { file: `${SHARED}${file}`, name };
    expect(originsOf(BARREL, {}, SHARED, memo).get(name), `the barrel's ${name}`).toEqual(want);
    expect(
      originsOf(`${SHARED}values.ts`, {}, SHARED, memo).get(name),
      `@mat-plan/shared/values' ${name}`,
    ).toEqual(want);
  });

  it('the modules that define them import no zod, even through their own imports', () => {
    const files = [...new Set(Object.values(ORIGINS))].map((f) => `packages/shared/src/${f}`);
    const zod = runtimeClosure(files, {
      edge: (i) => {
        if (!isRuntimeEdge(i)) return 'skip';
        return isZod(i) ? { blind: `zod ('${i.spec}')` } : 'follow';
      },
    });
    expect(zod.blind).toEqual([]);
    expect(importsOf(join(REPO_DIR, 'packages/shared/src/catalog-seed.ts')).imports).toContainEqual(
      expect.objectContaining({ spec: './catalog-activity-types', typeOnly: true }),
    );
  });
});
