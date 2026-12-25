import { readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { CODE_EXT, isRuntimeEdge, pathTo, runtimeClosure } from '@/test/import-graph';

/**
 * Settings shows these lists before a Restore, and its client code loads no zod and imports nothing
 * dynamically (`test/client-routes-are-zod-free.test.ts`). That guard walks from the routes, so it
 * sees this directory only once Settings imports it; this names the edge where it is added.
 */
const ROOTS = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' })
  .filter((file) => CODE_EXT.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => `apps/web/components/weights-check/${file}`);

function refusedFrom(roots: readonly string[]) {
  const refused: string[] = [];
  const { reached, blind } = runtimeClosure(roots, {
    edge: (ref, from) => {
      if (!isRuntimeEdge(ref)) return 'skip';
      if (/^zod(\/|$)/.test(ref.spec ?? '') || ref.kind === 'dynamic')
        refused.push(`${pathTo(from)}:${ref.line} → ${ref.spec}`);
      const file = ref.resolved;
      return file && !file.includes('node_modules/') && CODE_EXT.test(file) ? 'follow' : 'skip';
    },
  });
  return { refused, blind, files: reached.map((r) => r.file) };
}

describe('the shared weight check loads no zod', () => {
  it('no import reaches zod, and none is dynamic', () => {
    const { refused, blind, files } = refusedFrom(ROOTS);
    expect(refused).toEqual([]);
    expect(blind).toEqual([]);
    expect(ROOTS).toContain('apps/web/components/weights-check/weights-to-check.tsx');
    // It followed the edges that used to reach zod, so an empty list means something.
    expect(files).toEqual(
      expect.arrayContaining([
        'apps/web/lib/entries/last-time.ts',
        'apps/web/lib/local-day.ts',
        'packages/shared/src/values.ts',
      ]),
    );
  });

  it('would name one: the builder’s own words still load zod', () => {
    const { refused } = refusedFrom(['apps/web/components/program-builder/builder-text.ts']);
    expect(refused.length).toBeGreaterThan(0);
  });
});
