import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { readLanes } from '../../../.github/scripts/read-lanes.mjs';
import {
  blindSpots,
  CODE_EXT,
  importsOf,
  lineOf,
  REPO_DIR,
  resolveFrom,
  trackedAll,
} from './import-graph';

/**
 * 🔴 **No lane's file imports another lane's** (BETA1-G1 chunk 0 PR 13, P76). The lanes that run at
 * once are the two gate specs' `lane-*:` frontmatter lists, taken together and read with the parser
 * `guides:check` uses (`.github/scripts/read-lanes.mjs`). A file in one lane that imports a file in
 * another makes the importing lane wait on, or edit, the other's file: the gate 1 failure
 * (`docs/parallel-work.md`) the freeze's dry run found by hand. Shared words, paths and parts belong
 * to the contract owner (`lib/`, `components/ui/`, `@mat-plan/shared`), which no lane list holds.
 *
 * Imports are resolved by the compiler (`importsOf`, `test/import-graph.ts`): static, type-only,
 * side-effect, re-export, `import()`, `require`, across lines. `vi.mock`, `vi.doMock`,
 * `vi.importActual`, `vi.importMock`, `vi.unmock` and `vi.doUnmock` name a module too, so their first
 * argument counts: a literal, or a file-level `const` bound to one. **It fails closed:** a specifier it cannot follow in a lane's file (a computed
 * `import(p)`, an unresolved first-party path, a `vi.mock` of a variable) is a failure, not a pass,
 * as `blindSpots` makes it for the import-pins guard.
 */
const SPECS = [
  'docs/specs/beta-1-g1-first-invited-family.md',
  'docs/specs/beta-1-g2-three-to-five-groups.md',
];
/** The guard that compares the same specs' paths. It runs on import, so its list is read as text. */
const PATHS_GUARD = '.github/scripts/check-feature-guides.mjs';
/** The lanes the specs declare (L, P, O; H, R). One more, or one gone, is a change to this guard too. */
const LANE_COUNT = 5;
/**
 * Lanes whose folders do not exist yet, so the walk below has nothing of theirs to read. Take a name
 * off in the PR that adds its lane's first code file: `emptyLaneProblems` fails until then.
 */
const EMPTY_LANES = ['lane-h-history', 'lane-r-progress'];

const VI_MODULE_CALLS = new Set([
  'mock',
  'doMock',
  'importActual',
  'importMock',
  'unmock',
  'doUnmock',
]);

/** A file's top-level `const X = '<literal>'` bindings, so `vi.mock(X)` resolves like a literal. */
function constStrings(sf: ts.SourceFile): Map<string, string> {
  const out = new Map<string, string>();
  for (const st of sf.statements)
    if (ts.isVariableStatement(st) && st.declarationList.flags & ts.NodeFlags.Const)
      for (const d of st.declarationList.declarations)
        if (
          ts.isIdentifier(d.name) &&
          d.initializer &&
          (ts.isStringLiteral(d.initializer) || ts.isNoSubstitutionTemplateLiteral(d.initializer))
        )
          out.set(d.name.text, d.initializer.text);
  return out;
}

/** A module a file names, resolved; or, with `blind`, one the walk cannot follow. */
export type LaneRef = { resolved: string; line: number; text: string; blind?: string };

/**
 * Every module a file names, resolved: the graph's imports plus `vi.mock`-family literals; and each
 * one it cannot follow, as a `blind` ref.
 */
function refsOf(file: string, text?: string): LaneRef[] {
  const abs = join(REPO_DIR, file);
  const parsed = importsOf(abs, text);
  const refs: LaneRef[] = parsed.imports.flatMap((i) =>
    i.resolved ? [{ resolved: i.resolved, line: i.line, text: i.text }] : [],
  );
  for (const b of blindSpots(parsed))
    refs.push({ resolved: '', line: b.line, text: b.detail, blind: b.rule });
  const consts = constStrings(parsed.sf);
  const visit = (n: ts.Node): void => {
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      ts.isIdentifier(n.expression.expression) &&
      n.expression.expression.text === 'vi' &&
      VI_MODULE_CALLS.has(n.expression.name.text)
    ) {
      const arg = n.arguments[0];
      const spec =
        arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))
          ? arg.text
          : arg && ts.isIdentifier(arg)
            ? consts.get(arg.text)
            : undefined;
      if (spec !== undefined) {
        const resolved = resolveFrom(spec, abs);
        if (resolved)
          refs.push({ resolved, line: lineOf(parsed.sf, n), text: n.getText(parsed.sf) });
      } else {
        const line = lineOf(parsed.sf, n);
        refs.push({ resolved: '', line, text: n.getText(parsed.sf), blind: 'computed vi module' });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(parsed.sf);
  return refs;
}

/** The lane whose list holds `path` (an entry equal to it, or a directory above it), or null. */
const ownerOf = (lanes: Map<string, string[]>, path: string): string | null => {
  for (const [lane, entries] of lanes)
    if (entries.some((e) => path === e || path.startsWith(`${e}/`))) return lane;
  return null;
};

/**
 * Each import from a file in one lane to a file in another (`file:line → target (lane)`), and each
 * specifier in a lane's file the walk cannot follow (`file:line cannot be followed`).
 */
export function crossings(
  lanes: Map<string, string[]>,
  filesOf: (entries: string[]) => string[],
  refs: (file: string) => LaneRef[],
): string[] {
  const out: string[] = [];
  for (const [lane, entries] of lanes)
    for (const file of filesOf(entries).filter((f) => CODE_EXT.test(f)))
      for (const ref of refs(file)) {
        if (ref.blind) {
          out.push(`${file}:${ref.line} (${lane}) cannot be followed: ${ref.blind}: ${ref.text}`);
          continue;
        }
        const owner = ownerOf(lanes, ref.resolved);
        if (owner && owner !== lane)
          out.push(`${file}:${ref.line} (${lane}) → ${ref.resolved} (${owner}): ${ref.text}`);
      }
  return out;
}

/**
 * Non-vacuity, both ways: a lane the walk reads no code of must be in `named`, and a name in `named`
 * must be a declared lane that still holds none, so an exemption cannot outlive its reason.
 */
export function emptyLaneProblems(
  lanes: Map<string, string[]>,
  filesOf: (entries: string[]) => string[],
  named: readonly string[],
): string[] {
  const out = named.filter((n) => !lanes.has(n)).map((n) => `${n} is named empty, not declared`);
  for (const [lane, entries] of lanes) {
    const code = filesOf(entries).filter((f) => CODE_EXT.test(f)).length;
    if (code === 0 && !named.includes(lane)) out.push(`${lane} holds no code`);
    if (code > 0 && named.includes(lane))
      out.push(`${lane} holds code now: take it off EMPTY_LANES`);
  }
  return out;
}

describe('no lane’s file imports another lane’s (BETA1-G1 P76)', () => {
  const reads = SPECS.map((spec) => ({ spec, read: readLanes(join(REPO_DIR, spec)) }));
  const declared = reads.flatMap(({ read }) => [...(read?.lanes ?? [])]);
  const lanes = new Map(declared);
  const tracked = (entries: string[]) => trackedAll(...entries);

  it(`the specs declare exactly ${LANE_COUNT} non-empty lanes, read without errors`, () => {
    // A renamed key, a CRLF spec or a BOM would read as no lanes and pass every check below empty.
    for (const { spec, read } of reads) {
      expect(read, `${spec} declares no lanes`).not.toBeNull();
      expect(read!.errors).toEqual([]);
    }
    expect(declared).toHaveLength(LANE_COUNT);
    // A name in both specs would leave one of its two lists unread.
    expect(lanes.size, 'a lane is declared in both specs').toBe(LANE_COUNT);
    for (const [lane, entries] of lanes) expect(entries.length, lane).toBeGreaterThan(0);
  });

  it('reads the specs guides:check compares', () => {
    const source = readFileSync(join(REPO_DIR, PATHS_GUARD), 'utf8');
    const list = /^const CONCURRENT_SPECS = \[([^\]]*)\];$/m.exec(source)?.[1];
    expect(list, `${PATHS_GUARD} has no CONCURRENT_SPECS list`).toBeDefined();
    expect([...list!.matchAll(/'([^']+)'/g)].map((m) => m[1])).toEqual(SPECS);
  });

  it('the tree: no import crosses a lane', () => {
    expect(emptyLaneProblems(lanes, tracked, EMPTY_LANES)).toEqual([]);
    expect(crossings(lanes, tracked, (f) => refsOf(f))).toEqual([]);
  });

  describe('controls', () => {
    const LANES = new Map([
      ['lane-a', ['apps/web/components/day']],
      ['lane-b', ['apps/web/components/program-builder']],
    ]);
    const FILE = 'apps/web/components/day/__lane-fixture__.ts';
    // A lane's files are the fixture only when the lane's list holds it, as `trackedAll` would.
    const files = (entries: string[]) =>
      entries.some((e) => FILE.startsWith(`${e}/`)) ? [FILE] : [];

    it('a file that imports nothing of another lane passes', () => {
      const text = "import { PROGRAMS_LABEL } from '@/lib/constants';\n";
      expect(crossings(LANES, files, (f) => refsOf(f, text))).toEqual([]);
    });

    // Each form names lane B's `builder-text.ts`; each must be caught on its own.
    it.each([
      ['static', "import { BUILDER_COPY } from '@/components/program-builder/builder-text';"],
      ['relative', "import { BUILDER_COPY } from '../program-builder/builder-text';"],
      [
        'type-only',
        "import type { BUILDER_COPY } from '@/components/program-builder/builder-text';",
      ],
      ['side-effect', "import '@/components/program-builder/builder-text';"],
      ['re-export', "export { BUILDER_COPY } from '@/components/program-builder/builder-text';"],
      ['star', "export * from '@/components/program-builder/builder-text';"],
      ['dynamic', "void import('@/components/program-builder/builder-text');"],
      [
        'multi-line',
        "import {\n  BUILDER_COPY,\n  SAVE_FAILED,\n} from '@/components/program-builder/builder-text';",
      ],
      ['vi.mock', "vi.mock('@/components/program-builder/builder-text');"],
      ['vi.doMock', "vi.doMock('@/components/program-builder/builder-text', () => ({}));"],
      ['vi.importActual', "void vi.importActual('@/components/program-builder/builder-text');"],
      ['vi.importMock', "void vi.importMock('@/components/program-builder/builder-text');"],
      ['vi.unmock', "vi.unmock('@/components/program-builder/builder-text');"],
      ['vi.doUnmock', "vi.doUnmock('@/components/program-builder/builder-text');"],
      [
        'vi.mock of a file-level const',
        "const M = '@/components/program-builder/builder-text';\nvi.mock(M);",
      ],
      ['require', "const m = require('@/components/program-builder/builder-text');"],
    ])('a %s import of another lane’s file fails', (_form, text) => {
      const found = crossings(LANES, files, (f) => refsOf(f, `${text}\n`));
      expect(found).toHaveLength(1);
      expect(found[0]).toContain('apps/web/components/program-builder/builder-text.ts (lane-b)');
    });

    // The specs' own lanes, a file planted in one spec's lane that imports the other's.
    it.each([
      [
        'lane-h-history',
        'apps/web/components/history/__lane-fixture__.ts',
        "import { x } from '@/components/day/day-copy';",
        'apps/web/components/day/day-copy.ts (lane-l-logging-ui)',
      ],
      [
        'lane-r-progress',
        'apps/web/components/progress/__lane-fixture__.ts',
        "import { x } from '@/components/program-builder/builder-text';",
        'apps/web/components/program-builder/builder-text.ts (lane-p-programs-ui)',
      ],
    ])('a file in %s that imports the other spec’s lane fails', (lane, file, text, target) => {
      const planted = (entries: string[]) =>
        entries.some((e) => file.startsWith(`${e}/`)) ? [file] : [];
      const found = crossings(lanes, planted, (f) => refsOf(f, `${text}\n`));
      expect(found).toEqual([`${file}:1 (${lane}) → ${target}: ${text}`]);
    });

    describe('empty lanes', () => {
      const oneFile = (entries: string[]) =>
        entries.includes('apps/web/components/day') ? [FILE] : [];
      it.each([
        ['an empty lane that is named passes', ['lane-b'], []],
        ['an empty lane that is not named fails', [], ['lane-b holds no code']],
        [
          'a named lane that holds code fails',
          ['lane-a', 'lane-b'],
          ['lane-a holds code now: take it off EMPTY_LANES'],
        ],
        [
          'a name no spec declares fails',
          ['lane-b', 'lane-gone'],
          ['lane-gone is named empty, not declared'],
        ],
      ])('%s', (_case, named, problems) => {
        expect(emptyLaneProblems(LANES, oneFile, named)).toEqual(problems);
      });
    });

    // Fails closed: what the walk cannot follow is a failure in a lane's file, never a pass.
    it.each([
      [
        'a computed import()',
        "const p = '@/components/program-builder/builder-text';\nvoid import(p);",
      ],
      ['an unresolved first-party path', "import { X } from '@/components/program-builder/gone';"],
      [
        'a vi.mock of a computed specifier',
        "let p = '@/components/program-builder/builder-text';\nvi.mock(p);",
      ],
    ])('%s fails as a blind spot', (_form, text) => {
      const found = crossings(LANES, files, (f) => refsOf(f, `${text}\n`));
      expect(found, JSON.stringify(found)).toHaveLength(1);
      expect(found[0]).toContain('cannot be followed');
    });
  });
});
