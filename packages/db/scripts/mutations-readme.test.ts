import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { lanesHolding } from '@mat-plan/shared/program/fixtures';
import { describe, expect, it } from 'vitest';

import {
  allPatches,
  PATCH_DIR as DIR,
  patchNumber,
  runnerFiles,
  runnerOf,
} from './mutation-patches.mjs';

/**
 * The mutation gate's README is the one place that says what each patch breaks and which assertion
 * must go red (`mutations/README.md`). Six patches (326–329, 500–501) reached `main` with no row, and
 * nothing noticed: a patch without a row is a proof nobody can read. This pins the two lists to each
 * other in both directions.
 */
const patches = allPatches();
const readme = readFileSync(join(DIR, 'README.md'), 'utf8');
const rows = [...readme.matchAll(/^\|\s*`([^`]+\.patch)`[^|]*\|([^|]*)\|([^|]*)\|/gm)];
const listed = rows.map((m) => m[1]!);

describe('mutations/README.md lists every patch, and only real ones', () => {
  it('finds both lists (an empty one would pass everything below)', () => {
    expect(patches.length).toBeGreaterThan(100);
    expect(listed.length).toBeGreaterThan(100);
  });

  it('every patch file has a row', () => {
    expect(patches.filter((p) => !listed.includes(p))).toEqual([]);
  });

  it('every row names a patch that exists', () => {
    expect(listed.filter((p) => !patches.includes(p))).toEqual([]);
  });

  it('every row says what must go red', () => {
    const blank = rows.filter((m) => !/[a-z]/i.test(m[3]!)).map((m) => m[1]);
    expect(blank).toEqual([]);
  });

  it('no patch has two rows', () => {
    expect(listed.filter((p, i) => listed.indexOf(p) !== i)).toEqual([]);
  });
});

/**
 * **A patch's `.runner` file names the gate it reddens** (Beta 1 G1 chunk 2w, 2w0): `db:verify` by
 * default, `db:concurrency` for a race. A stray `.runner` (its patch renamed or retired) would be read
 * by nothing, and a bad word throws in `runnerOf`, so both are pinned here as well as in the gate.
 */
describe("every patch's runner is one the gate knows", () => {
  it('every .runner file belongs to a patch', () => {
    const orphans = runnerFiles().filter(
      (f) => !patches.includes(f.replace(/\.runner$/, '.patch')),
    );
    expect(orphans).toEqual([]);
  });

  it('every patch has a runner, and at least one runs on db:concurrency', () => {
    const races = patches.filter((p) => runnerOf(p) === 'concurrency');
    expect(races.length).toBeGreaterThan(0);
  });
});

/**
 * **Every patch number is unique and in a lane's block** (Beta 1 chunk 0 PR 10, P67 (a)). From 640
 * up a number must lie in exactly one block of `LANE_BLOCKS` (`packages/shared`), so two lanes
 * working at once cannot take the same one. The numbers below 640 predate the blocks: they are
 * pinned as the runs they form, so a new patch in a gap (613–629, say) fails whatever the count.
 */
const BLOCKS_FROM = 640;
const LEGACY_RUNS = [
  [1, 33],
  [35, 36],
  [39, 55],
  [57, 73],
  [80, 119],
  [121, 147],
  [149, 168],
  [170, 186],
  [201, 207],
  [209, 219],
  // 271, 272, 275–278 and 543: retired by 13+ PR 5b, with the correction they patched.
  [230, 270],
  [273, 274],
  [279, 409],
  [411, 417],
  [420, 433],
  [444, 448],
  [470, 505],
  [507, 516],
  [518, 518],
  [520, 542],
  [544, 561],
  [570, 591],
  [593, 594],
  [596, 612],
  [630, 639],
] as const;

/** What is wrong with a list of patch names: a shared number, a stray below 640, one in no block. */
function numberFaults(names: readonly string[]): string[] {
  const numbers = names.map(patchNumber);
  const runs = (ns: number[]) =>
    [...new Set(ns)]
      .sort((a, b) => a - b)
      .reduce<[number, number][]>((acc, n) => {
        const last = acc.at(-1);
        if (last && n === last[1] + 1) last[1] = n;
        else acc.push([n, n]);
        return acc;
      }, []);
  return [
    ...names.filter((name) => Number.isNaN(patchNumber(name))).map((name) => `${name}: no number`),
    ...numbers.filter((n, i) => numbers.indexOf(n) !== i).map((n) => `${n}: two patches`),
    ...(JSON.stringify(runs(numbers.filter((n) => n < BLOCKS_FROM))) === JSON.stringify(LEGACY_RUNS)
      ? []
      : ['the numbers below 640 are not the legacy runs']),
    ...numbers
      .filter((n) => n >= BLOCKS_FROM && lanesHolding('mutations', n).length !== 1)
      .map((n) => `${n}: in ${lanesHolding('mutations', n).length} lanes' blocks`),
  ];
}

describe("every patch number is unique and inside one lane's block (P67 (a))", () => {
  it('the committed patches', () => {
    expect(numberFaults(patches)).toEqual([]);
  });

  describe('controls, on made-up lists', () => {
    const legacy = LEGACY_RUNS.flatMap(([a, b]) =>
      Array.from({ length: b - a + 1 }, (_, i) => `${a + i}-x.patch`),
    );
    it('the legacy list alone passes', () => expect(numberFaults(legacy)).toEqual([]));
    it('a patch at 745 (lane P) passes', () =>
      expect(numberFaults([...legacy, '745-x.patch'])).toEqual([]));
    it('a patch at 1015, past every block, fails', () =>
      expect(numberFaults([...legacy, '1015-x.patch'])).toEqual(["1015: in 0 lanes' blocks"]));
    it('a new patch at 620, in a legacy gap, fails', () =>
      expect(numberFaults([...legacy, '620-x.patch'])).toHaveLength(1));
    it('two patches at 742 fail', () =>
      expect(numberFaults([...legacy, '742-a.patch', '742-b.patch'])).toEqual([
        '742: two patches',
      ]));
  });
});
