import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { type DayPlan, SETUP_REFUSAL } from '@mat-plan/shared';
import { DAY_PLAN_FIXTURE_SOURCES, DAY_PLAN_FIXTURES } from '@mat-plan/shared/program/fixtures';
import {
  PENDING_DAY_PLAN_FIXTURES,
  pendingDaySeed,
} from '@mat-plan/shared/program/fixtures/pending';
import { describe, expect, it } from 'vitest';

import {
  createFakeDayActions,
  createFakeSetupActions,
  type FakeSetupState,
} from '@/app/design/program/fakes';
import { WEB_DIR } from '@/test/source-scan';

import { type Case, exactlyOne, type Runner, SETUP_MEMBERS, type Transport } from './case';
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
 * The schedule facts a move case's fake decides from: the pending fixture that is this source's own
 * athlete, day and schedule, with one move already cleared, which counts for nothing. The first test
 * below holds the two to one athlete and day.
 */
const FACTS_OF: Partial<Record<string, Parameters<typeof pendingDaySeed>[0]>> = {
  'heavy-a-supersets': 'after-move-home',
};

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
  const seed = c.from in FACTS_OF ? pendingDaySeed(FACTS_OF[c.from]!) : undefined;
  const { day } = plan;
  const fake = createFakeDayActions(
    plan,
    (next) => {
      plan = next;
    },
    seed,
  );
  return {
    day: fake.actions,
    setup: createFakeSetupActions(SETUP_CALLER[c.as]).actions,
    async readDay(asked = day) {
      if (asked !== day) throw new Error(`${c.id}: the fake holds ${day}, not ${asked}`);
      return structuredClone(plan);
    },
    async workoutNamed(name) {
      if (!seed) throw new Error(`${c.id}: "${c.from}" has no schedule facts on the fake`);
      const workouts = seed.facts.programs.flatMap((p) => p.workouts);
      return exactlyOne(
        workouts.filter((w) => w.name === name),
        `workout "${name}"`,
        `${c.from}'s facts`,
      ).workoutPublicId;
    },
  };
}

/**
 * **What the setup fake knows of each login** (chunk 2w 2w1): the state the real runner gives the
 * same login (`real-runner.test.ts`: the owner's membership, the admissions it inserts). A join
 * admission is `no_admission` to setup (RG48), as the writer answers it. A new login fails to
 * compile here, so the fake can never run a setup case for a login it does not model.
 */
const SETUP_CALLER: Record<Case['as'], FakeSetupState> = {
  owner: { member: true, admission: SETUP_REFUSAL.no_admission },
  'no-household': { member: false, admission: SETUP_REFUSAL.no_admission },
  invited: { member: false, admission: 'create' },
  'join-invited': { member: false, admission: SETUP_REFUSAL.no_admission },
};

/**
 * D9 (chunk 2 plan): each case file defines one case, under its own name, and every case has a
 * file. A case's id is its file's name; an RG case's file is the id in lower case (`rg08.ts` holds
 * RG08), since file names are kebab-case and an RG id is not. Read as text: a computed import would
 * be a spot the import pins cannot follow.
 */
function caseFileFaults(texts: Record<string, string>, ids: readonly string[]): string[] {
  const idOf = (file: string) => (/^rg\d{2}$/.test(file) ? file.toUpperCase() : file);
  const named = Object.keys(texts).map(idOf);
  return [
    ...Object.entries(texts).flatMap(([file, text]) => {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(file))
        return [`${file}.ts: not a lower-case kebab-case name`];
      const defined = [...text.matchAll(/^\s*id: '([^']*)',$/gm)].map((m) => m[1]);
      return defined.length === 1 && defined[0] === idOf(file)
        ? []
        : [`${file}.ts defines ${defined.join(', ') || 'nothing'}, not ${idOf(file)}`];
    }),
    ...(named.every((id) => ids.includes(id)) && ids.every((id) => named.includes(id))
      ? []
      : [
          `cases: ${ids.filter((id) => !named.includes(id)).join(', ') || 'none'} has no file; ` +
            `${named.filter((id) => !ids.includes(id)).join(', ') || 'none'} has no case`,
        ]),
    ...ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => `cases: ${id} is listed twice`),
  ];
}

describe('every case that lists the fake runner', () => {
  it.each(Object.entries(FACTS_OF))(
    '%s: its facts are its own athlete and day’s',
    (from, facts) => {
      const plan = DAY_PLAN_FIXTURES[from as keyof typeof DAY_PLAN_FIXTURES];
      const seeded = PENDING_DAY_PLAN_FIXTURES[facts!];
      expect([seeded.profilePublicId, seeded.day, seeded.today]).toEqual([
        plan.profilePublicId,
        plan.day,
        plan.today,
      ]);
      expect(pendingDaySeed(facts!).facts.moves.filter((m) => !m.clearedByClientId)).toEqual([]);
    },
  );

  it.each(CASES.filter((c) => c.runners.includes('fake')))('$id', async (c) => {
    await c.steps(fakeTransport(c));
  });
});

describe('the case list', () => {
  const RUNNERS: readonly Runner[] = ['real', 'fake'];

  it('holds every case in cases/, once, each defined in the file of its own name', () => {
    const dir = join(WEB_DIR, 'test/case-table/cases');
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
      .map((f) => f.replace(/\.ts$/, ''));
    expect(files.length).toBeGreaterThan(0);
    const texts = Object.fromEntries(
      files.map((file) => [file, readFileSync(join(dir, `${file}.ts`), 'utf8')]),
    );
    expect(
      caseFileFaults(
        texts,
        CASES.map((c) => c.id),
      ),
    ).toEqual([]);
  });

  it('controls (D9): a misnamed, upper-case or second case in a file fails; rg08.ts is RG08', () => {
    const file = (id: string) => `export const c: Case = {\n  id: '${id}',\n};\n`;
    expect(
      caseFileFaults({ rg08: file('RG08'), 'tick-read-untick': file('tick-read-untick') }, [
        'RG08',
        'tick-read-untick',
      ]),
    ).toEqual([]);
    // RG08's case in rg11.ts: the file says one id, the case another.
    expect(caseFileFaults({ rg11: file('RG08') }, ['RG08'])).toEqual([
      'rg11.ts defines RG08, not RG11',
      'cases: RG08 has no file; RG11 has no case',
    ]);
    // An upper-case name is not a kebab-case file, even when it spells the id.
    expect(caseFileFaults({ RG08: file('RG08') }, ['RG08'])).toEqual([
      'RG08.ts: not a lower-case kebab-case name',
    ]);
    // A file holding two cases, and a case listed twice.
    expect(caseFileFaults({ rg08: file('RG08') + file('RG11') }, ['RG08', 'RG08'])).toEqual([
      'rg08.ts defines RG08, RG11, not RG08',
      'cases: RG08 is listed twice',
    ]);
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

  it('runs a case signed in as anyone but the owner on the real runner only, unless it is setup’s', () => {
    // The day fake has no session: such a case would pass there whoever it claimed to be. The setup
    // fake is seeded per login (`SETUP_CALLER`), so a setup case is held to who it signs in as.
    const isSetup = (c: Case) => (SETUP_MEMBERS as readonly string[]).includes(c.action);
    expect(
      CASES.filter((c) => c.as !== 'owner' && c.runners.includes('fake') && !isSetup(c)),
    ).toEqual([]);
  });
});
