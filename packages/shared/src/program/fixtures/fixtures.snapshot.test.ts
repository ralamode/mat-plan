import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  DAY_PLAN_FIXTURES,
  PROGRAM_LIST_FIXTURES,
  PROGRAM_VIEW_FIXTURES,
  WORKOUT_DRAFT_FIXTURES,
} from './index';

/**
 * **The main fixtures, frozen before the builder moved onto `dueness.ts`** (chunk 0 PR 7a, plan
 * `docs/plans/beta1-g1-chunk-0-refresh-pr-7.md`, files row 3). This file's digests were recorded
 * in 7a's first commit, against the builder as it stood on `main`, and that commit's diff touches
 * no builder. The builder's move (row 2) is then a refactor this test proves: every main fixture
 * serializes to the same bytes as before.
 *
 * **A digest per fixture, not a snapshot file:** Prettier owns `**\/*.json` and `toMatchSnapshot`
 * compares bytes (`docs/lessons.md`, "`toMatchSnapshot` is the wrong tool for a layout
 * baseline"), and a fixture's full text would be thousands of lines in the diff. The name says
 * which fixture changed; `git show <first commit>:…/build.ts` rebuilds the old one to compare.
 *
 * 🔴 **Never re-record a digest to make this pass.** A main fixture that changes on purpose (a
 * contract change, a pending fixture moving to its main map) changes in its own PR, which updates
 * the digest beside the reason; db:verify's comparison of the resolver with the day map is the
 * second control for the day fixtures.
 */

const MAPS = {
  day: DAY_PLAN_FIXTURES,
  draft: WORKOUT_DRAFT_FIXTURES,
  list: PROGRAM_LIST_FIXTURES,
  view: PROGRAM_VIEW_FIXTURES,
} as const;

/** The first 16 hex digits of the fixture's JSON's SHA-256: enough to tell two builds apart. */
function digestOf(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
}

const RECORDED: Record<string, string> = {
  'day/today-two-programs': '2dba1097ecbb455c',
  'day/yesterday-half-done': '2fcff4203376aab8',
  'day/sunday-rest-stretch-only': 'e97a6d3128a436c2',
  'day/no-program': '886e73b480e51785',
  'day/not-on-a-program-that-day': 'b8aafdfc730387dc',
  'day/today-stretching-first': 'b31de198e00193cf',
  'day/tomorrow-read-only': 'f4aac60dd7297c6e',
  'day/heavy-a-supersets': '04971b9861fbbec6',
  'day/yesterday-edited-after-logging': 'e4eaed220efe9002',
  'day/workout-left-the-week': 'e6eabbf873fa9833',
  'day/closed-day-logged-only': '22b5a07033cca646',
  'day/closed-day-program-since-left': '894827a8883ecdb2',
  'day/archived-athlete-today': 'a0b0b5c51494d8de',
  'day/closed-day-nothing-logged': 'acf930dde61c1f53',
  'day/archived-athlete-nothing-logged': 'e04633d21e7c4a04',
  'day/future-preview': '0e069dd4274459cb',
  'day/every-type-once': '859f8dcb830ecc4b',
  'day/coach-label-program-ending-today': '4a4faf1c50133285',
  'day/today-three-programs-one-ending': 'ec68e2f1b03a1539',
  'day/unit-edited-after-logging': '6fe0a3f714fc36ba',
  'draft/heavy-a-draft': 'e6937d3a71b3141e',
  'draft/new-workout-empty': '7d96fd865fbae5fe',
  'list/programs-list': '6ee985cd1bf75bc3',
  'list/programs-list-archived-athlete': '4fb8bb966f3b8224',
  'view/family-program': 'c3c0bd0260f776fc',
  'view/family-program-after-take-off': '368b61ee857bc3fb',
  'view/new-program-empty': '184f1ff5476dfdf8',
  'view/adult-program-with-copy': 'f663973c676deaf9',
  'view/family-program-archived-athlete': '2e989660249967b2',
  'view/family-program-full-weekday': '244269dd6c6fc8a1',
  // Added by chunk 0 PR 7b (P51), a new main fixture, not a change to one: the starter's stand-in.
  'view/starter-stand-in': 'e9d1aa5a52a41636',
};

describe('the main fixtures are what they were before the builder moved onto dueness.ts', () => {
  const built = Object.entries(MAPS).flatMap(([map, fixtures]) =>
    Object.entries(fixtures).map(([name, fixture]) => ({ key: `${map}/${name}`, fixture })),
  );

  it('records every main fixture, and only those', () => {
    expect(built.map((entry) => entry.key).sort()).toEqual(Object.keys(RECORDED).sort());
  });

  it.each(built)('$key', ({ key, fixture }) => {
    expect(digestOf(fixture)).toBe(RECORDED[key]);
  });

  it('control: a one-character change to a fixture changes its digest', () => {
    const fixture = structuredClone(DAY_PLAN_FIXTURES['today-two-programs']);
    const before = digestOf(fixture);
    fixture.day = fixture.day.replace(/.$/, (c) => String((Number(c) + 1) % 10));
    expect(digestOf(fixture)).not.toBe(before);
  });
});
