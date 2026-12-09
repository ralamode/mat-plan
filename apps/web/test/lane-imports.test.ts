import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { readLanes } from '../../../.github/scripts/read-lanes.mjs';
import { CODE_EXT, importsOf, lineOf, REPO_DIR, resolveFrom, trackedAll } from './import-graph';

/**
 * 🔴 **No lane's file imports another lane's** (BETA1-G1 chunk 0 PR 13, P76). The lanes that run at
 * once after the freeze are the spec's `lane-*:` frontmatter lists, read with the parser
 * `guides:check` uses (`.github/scripts/read-lanes.mjs`). A file in one lane that imports a file in
 * another makes the importing lane wait on, or edit, the other's file: the gate 1 failure
 * (`docs/parallel-work.md`) the freeze's dry run found by hand. Shared words, paths and parts belong
 * to the contract owner (`lib/`, `components/ui/`, `@mat-plan/shared`), which no lane list holds.
 *
 * Imports are resolved by the compiler (`importsOf`, `test/import-graph.ts`): static, type-only,
 * side-effect, re-export, `import()`, `require`, across lines. `vi.mock`, `vi.doMock`,
 * `vi.importActual` and `vi.importMock` name a module too, so their literal first argument counts.
 */
const SPEC = 'docs/specs/beta-1-g1-first-invited-family.md';
/** The lanes the spec declares (L, P, O). A fourth, or one gone, is a change to this guard too. */
const LANE_COUNT = 3;

const VI_MODULE_CALLS = new Set(['mock', 'doMock', 'importActual', 'importMock', 'unmock']);

export type LaneRef = { resolved: string; line: number; text: string };

/** Every module a file names, resolved: the graph's imports plus `vi.mock`-family literals. */
function refsOf(file: string, text?: string): LaneRef[] {
  const abs = join(REPO_DIR, file);
  const parsed = importsOf(abs, text);
  const refs: LaneRef[] = parsed.imports.flatMap((i) =>
    i.resolved ? [{ resolved: i.resolved, line: i.line, text: i.text }] : [],
  );
  const visit = (n: ts.Node): void => {
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      ts.isIdentifier(n.expression.expression) &&
      n.expression.expression.text === 'vi' &&
      VI_MODULE_CALLS.has(n.expression.name.text)
    ) {
      const arg = n.arguments[0];
      if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) {
        const resolved = resolveFrom(arg.text, abs);
        if (resolved)
          refs.push({ resolved, line: lineOf(parsed.sf, n), text: n.getText(parsed.sf) });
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

/** Each import from a file in one lane to a file in another: `file:line → target (lane)`. */
export function crossings(
  lanes: Map<string, string[]>,
  filesOf: (entries: string[]) => string[],
  refs: (file: string) => LaneRef[],
): string[] {
  const out: string[] = [];
  for (const [lane, entries] of lanes)
    for (const file of filesOf(entries).filter((f) => CODE_EXT.test(f)))
      for (const ref of refs(file)) {
        const owner = ownerOf(lanes, ref.resolved);
        if (owner && owner !== lane)
          out.push(`${file}:${ref.line} (${lane}) → ${ref.resolved} (${owner}): ${ref.text}`);
      }
  return out;
}

describe('no lane’s file imports another lane’s (BETA1-G1 P76)', () => {
  const read = readLanes(join(REPO_DIR, SPEC));

  it(`the spec declares exactly ${LANE_COUNT} non-empty lanes, read without errors`, () => {
    // A renamed key, a CRLF spec or a BOM would read as no lanes and pass every check below empty.
    expect(read, `${SPEC} declares no lanes`).not.toBeNull();
    expect(read!.errors).toEqual([]);
    expect(read!.lanes.size).toBe(LANE_COUNT);
    for (const [lane, entries] of read!.lanes) expect(entries.length, lane).toBeGreaterThan(0);
  });

  it('the tree: no import crosses a lane', () => {
    const files = (entries: string[]) => trackedAll(...entries);
    // Non-vacuity: each lane holds code the walk reads.
    for (const [lane, entries] of read!.lanes)
      expect(
        files(entries).filter((f) => CODE_EXT.test(f)).length,
        `${lane} holds no code`,
      ).toBeGreaterThan(0);
    expect(crossings(read!.lanes, files, (f) => refsOf(f))).toEqual([]);
  });

  describe('controls', () => {
    const LANES = new Map([
      ['lane-a', ['apps/web/components/day']],
      ['lane-b', ['apps/web/components/program-builder']],
    ]);
    const FILE = 'apps/web/components/day/__lane-fixture__.ts';
    const files = () => [FILE];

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
    ])('a %s import of another lane’s file fails', (_form, text) => {
      const found = crossings(LANES, files, (f) => refsOf(f, `${text}\n`));
      expect(found).toHaveLength(1);
      expect(found[0]).toContain('apps/web/components/program-builder/builder-text.ts (lane-b)');
    });
  });
});
