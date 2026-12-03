import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { DayPlan } from '@mat-plan/shared';
import { DAY_PLAN_FIXTURE_SOURCES, DAY_PLAN_FIXTURES } from '@mat-plan/shared/program/fixtures';
import { describe, expect, it } from 'vitest';

import { createFakeDayActions } from '@/app/design/program/fakes';
import { WEB_DIR } from '@/test/source-scan';

import type { Case, Runner, Transport } from './case';
import { CASES } from './cases';

/**
 * **The fake runner: each case that lists `fake`, over the preview route's day fake** (Beta 1
 * chunk 0, PR 6). A case's expected values are written in the case, and both runners are held to
 * them. A fake passing is never proof that the real action does the same: that is the real runner's
 * (`real-runner.test.ts`).
 *
 * Also here: the checks on the list itself, which need no database.
 */

/**
 * **The fake transport: the day fake over the case's fixture** (P16). It has no session, no
 * program members (the program fake shares no state with the day fake) and no database to read
 * directly, so it supplies only `day` and `readDay`; a case that needs more lists the real runner
 * only. Each call makes a new fake, so no case sees another's writes. Here, in a test file, because
 * outside the preview route only a test may import the fakes and the fixtures.
 */
function fakeTransport(c: Case): Transport {
  if (!(c.from in DAY_PLAN_FIXTURES)) throw new Error(`${c.id}: no fixture "${c.from}"`);
  let plan: DayPlan = structuredClone(DAY_PLAN_FIXTURES[c.from as keyof typeof DAY_PLAN_FIXTURES]);
  const fake = createFakeDayActions(plan, (next) => {
    plan = next;
  });
  return { day: fake.actions, readDay: async () => structuredClone(plan) };
}

describe('every case that lists the fake runner', () => {
  it.each(CASES.filter((c) => c.runners.includes('fake')))('$id', async (c) => {
    await c.steps(fakeTransport(c));
  });
});

describe('the case list', () => {
  const RUNNERS: readonly Runner[] = ['real', 'fake'];

  it('holds every case in cases/, once, each defined in the file of its own name', () => {
    const files = readdirSync(join(WEB_DIR, 'test/case-table/cases'))
      .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
      .map((f) => f.replace(/\.ts$/, ''))
      .sort();
    expect(files.length).toBeGreaterThan(0);
    expect(CASES.map((c) => c.id).sort()).toEqual(files);
    // Each file defines one case, under its own name: two ids swapped between files fail here. Read
    // as text: a computed import would be a spot the import pins cannot follow.
    for (const file of files) {
      const text = readFileSync(join(WEB_DIR, 'test/case-table/cases', `${file}.ts`), 'utf8');
      expect(
        [...text.matchAll(/^\s*id: '([^']*)',$/gm)].map((m) => m[1]),
        file,
      ).toEqual([file]);
    }
  });

  it('states why a runner is left out, and only then', () => {
    for (const c of CASES) {
      const left = RUNNERS.filter((r) => !c.runners.includes(r));
      expect(c.runners.length, c.id).toBeGreaterThan(0);
      expect(Boolean(c.only), `${c.id}: \`only\` says why ${left.join(', ')} is left out`).toBe(
        left.length > 0,
      );
    }
  });

  it('starts every case on a fixture that exists', () => {
    expect(CASES.filter((c) => !(c.from in DAY_PLAN_FIXTURE_SOURCES)).map((c) => c.id)).toEqual([]);
  });

  it('runs a case signed in as anyone but the owner on the real runner only', () => {
    // The fakes have no session: such a case would pass there whoever it claimed to be.
    expect(CASES.filter((c) => c.as !== 'owner' && c.runners.includes('fake'))).toEqual([]);
  });
});
