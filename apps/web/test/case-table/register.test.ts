import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { REGISTER_SPEC } from '../../../../.github/scripts/test-changed.mjs';
import { REPO_DIR, TEST_FILE, trackedAll } from '../import-graph';
import type { Case } from './case';
import { CASES } from './cases';
import {
  CAPABILITIES,
  RG_ID,
  RG_ID_PATTERN,
  RG_REGISTER,
  type Capability,
  type CapabilityState,
  type RegisterEntry,
} from './register';

/**
 * 🔴 **The register's guard** (Beta 1 chunk 0 PR 10, P69, P70). The spec is the source of the ids
 * and the gates; `register.ts` holds the layer and the capabilities; `CASES` holds what is active.
 * Each rule is a function over its inputs, so every control runs on made-up input: the case
 * controls on a made-up register and capability states, so a capability flip changes none of them;
 * the id and release controls on edited copies of the spec's rows and the register, so a spec Delta
 * that retires an id they edit rewrites them.
 */

const GATES = ['G1a', 'G1b', 'v1.5', '—'] as const;
type Gate = (typeof GATES)[number];
type Row = { id: string; gate: string };
type CaseLike = Pick<Case, 'id' | 'runners'>;
type Capabilities = Record<string, CapabilityState>;

/** Every row of the spec's register, indented or not: `| RG01 | G1a  | …`. Any digits, so a row
 * past `RG_ID`'s shape is read and refused rather than skipped. */
const rowsOf = (text: string): Row[] =>
  [...text.matchAll(/^\s*\|\s*(RG\d+)\s*\|\s*([^|]*?)\s*\|/gm)].map(([, id, gate]) => ({
    id: id!,
    gate: gate!,
  }));

/** (1) The rows run from RG01 without a gap or a repeat, each an `RG_ID` with a known gate. */
function rowFaults(rows: readonly Row[]): string[] {
  return rows.flatMap(({ id, gate }, i) => [
    ...(id === `RG${String(i + 1).padStart(2, '0')}` ? [] : [`row ${i + 1} is ${id}`]),
    ...(RG_ID.test(id) ? [] : [`${id}: not an RG id`]),
    ...((GATES as readonly string[]).includes(gate) ? [] : [`${id}: gate "${gate}"`]),
  ]);
}

/**
 * (1) The register holds exactly the spec's live ids; a G1a action entry names what it requires, and
 * only a v1.5 id is an example (no runner executes one, so a G1a id filed as one would never run).
 */
function idFaults(rows: readonly Row[], register: readonly RegisterEntry[]): string[] {
  const live = rows.filter((r) => r.gate !== '—').map((r) => r.id);
  const registered = register.map((e) => e.id);
  const gate = new Map(rows.map((r) => [r.id, r.gate as Gate]));
  return [
    ...live.filter((id) => !registered.includes(id)).map((id) => `${id}: live, not registered`),
    ...registered.filter((id) => !live.includes(id)).map((id) => `${id}: registered, not live`),
    ...registered.filter((id, i) => registered.indexOf(id) !== i).map((id) => `${id}: twice`),
    // P70: a G1a action entry names its capabilities; a G1b one has none until G1b's plans do.
    ...register
      .filter((e) => e.layer === 'action' && (gate.get(e.id) === 'G1a') !== !!e.requires?.length)
      .map(
        (e) =>
          `${e.id}: ${gate.get(e.id)} with requires ${JSON.stringify(e.layer === 'action' && e.requires)}`,
      ),
    ...register
      .filter((e) => e.layer === 'example' && gate.get(e.id) !== 'v1.5')
      .map((e) => `${e.id}: an example at ${gate.get(e.id)}`),
  ];
}

/** (2)–(5): the cases agree with the register and the capabilities. */
function caseFaults(
  register: readonly RegisterEntry[],
  cases: readonly CaseLike[],
  capabilities: Capabilities,
): string[] {
  const hasCase = (id: string) => cases.some((c) => c.id === id);
  return [
    ...register.flatMap((e) => {
      const requires = e.layer === 'action' ? (e.requires ?? []) : [];
      // (4) An entry with no `requires` (a G1b id, a component, a correction, an example) has no case.
      if (requires.length === 0)
        return hasCase(e.id) ? [`${e.id}: a case, but nothing it requires`] : [];
      // (2) Every capability it requires is implemented ⇔ it has a case.
      const ready = requires.every((c) => capabilities[c] === 'implemented');
      if (ready && !hasCase(e.id)) return [`${e.id}: ${requires.join(' + ')} implemented, no case`];
      if (!ready && hasCase(e.id))
        return [`${e.id}: a case, but ${requires.join(' + ')} not all implemented`];
      return [];
    }),
    // (3) An active case runs on the real runner (which fails one whose steps never call its action).
    ...cases
      .filter((c) => RG_ID.test(c.id) && !c.runners.includes('real'))
      .map((c) => `${c.id}: active, but not on the real runner`),
    // An id that starts like one but is not an `RG_ID` (`RG02b`, `RG2`) would skip (3) and (5).
    ...cases
      .filter((c) => c.id.startsWith('RG') && !RG_ID.test(c.id))
      .map((c) => `${c.id}: not an RG id`),
    // (5) Every RG case is a registered action entry.
    ...cases
      .filter((c) => RG_ID.test(c.id))
      .filter((c) => !register.some((e) => e.id === c.id && e.layer === 'action'))
      .map((c) => `${c.id}: a case with no action entry`),
  ];
}

/**
 * A call whose body vitest may not run: `.skip`, `.todo`, `.skipIf(…)` or `.runIf(…)` anywhere in a
 * test API's chain (`describe.skip.each(…)`, `describe.concurrent.skip`). A conditional one counts
 * as skipped: the release check then reports the entry inactive, never active when it is not.
 */
const SKIPPED = /^(?:describe|suite|it|test)\b[\s\S]*\.(?:skip|todo|skipIf|runIf)\b/;

/**
 * P70: a component or correction entry's test is a test title that starts with its id (never
 * `.todo` or `.skip`, nor inside a skipped suite), in a test file under its `owner`, whose callback
 * calls `expect`.
 */
function ownerTestFound(id: string, owner: string, files: Record<string, string>): boolean {
  const titled = new RegExp(`^${id}\\b`);
  const callsExpect = (node: ts.Node): boolean =>
    (ts.isCallExpression(node) &&
      (ts.isIdentifier(node.expression)
        ? node.expression.text === 'expect'
        : ts.isPropertyAccessExpression(node.expression) &&
          ts.isIdentifier(node.expression.expression) &&
          node.expression.expression.text === 'expect')) ||
    ts.forEachChild(node, callsExpect) === true;
  return Object.entries(files).some(([path, text]) => {
    if (!path.startsWith(owner) || !TEST_FILE.test(path)) return false;
    let found = false;
    const visit = (node: ts.Node): void => {
      // Nothing under a skipped suite or test runs, so nothing there counts.
      if (ts.isCallExpression(node) && SKIPPED.test(node.expression.getText())) return;
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        ['it', 'test'].includes(node.expression.text)
      ) {
        const [title, callback] = node.arguments;
        if (
          title &&
          ts.isStringLiteralLike(title) &&
          titled.test(title.text) &&
          callback &&
          (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) &&
          callsExpect(callback.body)
        )
          found = true;
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true));
    return found;
  });
}

/**
 * **The G1a release assertion** (P70), off until the G1a release PR turns it on: every G1a entry is
 * active (an action entry has a case; a component or correction entry has its owner's test), and no
 * `.todo` (on `it`, `test` or `describe`) titled with a G1a id is left in any `owed.test.ts`.
 */
function releaseFaults(
  rows: readonly Row[],
  register: readonly RegisterEntry[],
  cases: readonly CaseLike[],
  files: Record<string, string>,
): string[] {
  const g1a = new Set(rows.filter((r) => r.gate === 'G1a').map((r) => r.id));
  const owed = Object.entries(files)
    .filter(([path]) => path.endsWith('owed.test.ts'))
    .flatMap(([path, text]) =>
      [
        ...text.matchAll(
          new RegExp(`\\b(?:it|test|describe)\\.todo\\(\\s*['"\`](${RG_ID_PATTERN})\\b`, 'g'),
        ),
      ]
        .filter(([, id]) => g1a.has(id!))
        .map(([, id]) => `${id}: still owed in ${path}`),
    );
  const inactive = register
    .filter((e) => g1a.has(e.id))
    .filter((e) =>
      e.layer === 'component' || e.layer === 'correction'
        ? !ownerTestFound(e.id, e.owner, files)
        : !cases.some((c) => c.id === e.id),
    )
    .map((e) => `${e.id}: not active`);
  return [...inactive, ...owed];
}

const specText = readFileSync(join(REPO_DIR, REGISTER_SPEC), 'utf8');
const rows = rowsOf(specText);
const trackedTexts = (...paths: string[]): Record<string, string> =>
  Object.fromEntries(
    trackedAll(...paths).map((path) => [path, readFileSync(join(REPO_DIR, path), 'utf8')]),
  );
/** Every component or correction entry's owner, read from the register, never listed by hand. */
const OWNERS = [
  ...new Set(
    RG_REGISTER.flatMap((e) =>
      e.layer === 'component' || e.layer === 'correction' ? [e.owner] : [],
    ),
  ),
];

describe('(1) the register holds the spec’s live ids', () => {
  it('reads every row of the spec’s register: RG01 to RG50, ten retired, 40 live', () => {
    expect(rows).toHaveLength(50);
    expect(rows.filter((r) => r.gate !== '—')).toHaveLength(40);
    expect(rowFaults(rows)).toEqual([]);
  });

  it('the register is those 40, each G1a action entry with what it requires', () => {
    expect(idFaults(rows, RG_REGISTER)).toEqual([]);
  });

  it('controls: a row retired in a copy, a repeated row and an unknown gate each fail', () => {
    const retired = rowsOf(specText.replace(/^(\s*\|\s*RG26\s*\|)\s*G1a\s*\|/m, '$1 —    |'));
    // Retired, it is no longer live, and no longer a G1a entry that may name a capability.
    expect(idFaults(retired, RG_REGISTER)).toEqual([
      'RG26: registered, not live',
      'RG26: — with requires ["moves"]',
    ]);
    const repeated = rowsOf(`${specText}\n  | RG50 | G1a  | again |\n`);
    expect(rowFaults(repeated)).toEqual(['row 51 is RG50']);
    expect(rowFaults([{ id: 'RG01', gate: 'G2' }])).toEqual(['RG01: gate "G2"']);
    expect(rowFaults([{ id: 'RG1', gate: 'G1a' }])).toEqual(['row 1 is RG1', 'RG1: not an RG id']);
    // A G1b id given a capability, and a G1a action entry with none.
    const misfiled = RG_REGISTER.map((e): RegisterEntry =>
      e.id === 'RG12'
        ? { id: 'RG12', layer: 'action', requires: ['moves'] }
        : e.id === 'RG02'
          ? { id: 'RG02', layer: 'action' }
          : e,
    );
    expect(idFaults(rows, misfiled)).toHaveLength(2);
    // A G1a id filed as an example would need no capability and no case; only v1.5's may be one.
    const example = RG_REGISTER.map((e): RegisterEntry =>
      e.id === 'RG10' ? { id: 'RG10', layer: 'example' } : e,
    );
    expect(idFaults(rows, example)).toEqual(['RG10: an example at G1a']);
  });
});

describe('(2)–(5) the cases agree with the register and the capabilities', () => {
  it('today', () => {
    expect(caseFaults(RG_REGISTER, CASES, CAPABILITIES)).toEqual([]);
  });

  // Made-up entries and capability states, so a writer PR's flip in `register.ts` changes none of
  // these controls (#952 round 1).
  describe('controls, on a made-up register, cases and capabilities', () => {
    const states = (done: readonly Capability[] = []): Capabilities =>
      Object.fromEntries(
        Object.keys(CAPABILITIES).map((c) => [
          c,
          done.includes(c as Capability) ? 'implemented' : 'pending',
        ]),
      );
    const pending = states();
    const movesDone = states(['moves']);
    const bothDone = states(['moves', 'setup']);
    const REGISTER: readonly RegisterEntry[] = [
      { id: 'RG02', layer: 'action', requires: ['moves'] },
      { id: 'RG06', layer: 'component', owner: 'apps/web/components/day/' },
      { id: 'RG12', layer: 'action' },
    ];
    const real = (id: string): CaseLike => ({ id, runners: ['real', 'fake'] });

    it('(2) a capability flipped with no case fails, and a case before its capability fails', () => {
      expect(caseFaults(REGISTER, [], movesDone)).toEqual(['RG02: moves implemented, no case']);
      expect(caseFaults(REGISTER, [real('RG02')], movesDone)).toEqual([]);
      expect(caseFaults(REGISTER, [real('RG02')], pending)).toEqual([
        'RG02: a case, but moves not all implemented',
      ]);
    });

    it('(2) an entry requiring two waits for the second', () => {
      const two: RegisterEntry[] = [{ id: 'RG01', layer: 'action', requires: ['moves', 'setup'] }];
      expect(caseFaults(two, [], movesDone)).toEqual([]);
      expect(caseFaults(two, [real('RG01')], movesDone)).toHaveLength(1);
      expect(caseFaults(two, [], bothDone)).toHaveLength(1);
      expect(caseFaults(two, [real('RG01')], bothDone)).toEqual([]);
    });

    it('(3) an active case on the fake alone fails', () => {
      const fakeOnly: CaseLike = { id: 'RG02', runners: ['fake'] };
      expect(caseFaults(REGISTER, [fakeOnly], movesDone)).toEqual([
        'RG02: active, but not on the real runner',
      ]);
    });

    it('(4) a case for an entry with no `requires` fails', () => {
      expect(caseFaults(REGISTER, [real('RG12')], pending)).toEqual([
        'RG12: a case, but nothing it requires',
      ]);
      expect(caseFaults(REGISTER, [real('RG06')], pending)).toEqual([
        'RG06: a case, but nothing it requires',
        'RG06: a case with no action entry',
      ]);
    });

    it('(5) an RG case with no action entry fails; a contract case is not an RG case', () => {
      expect(caseFaults(REGISTER, [real('RG99')], pending)).toEqual([
        'RG99: a case with no action entry',
      ]);
      expect(caseFaults(REGISTER, [real('tick-read-untick')], pending)).toEqual([]);
      expect(caseFaults(REGISTER, [{ id: 'RG02b', runners: ['fake'] }], pending)).toEqual([
        'RG02b: not an RG id',
      ]);
    });
  });
});

describe('component and correction entries: their owner’s test (P70)', () => {
  it('each component or correction owner is a tracked directory', () => {
    expect(OWNERS.length).toBeGreaterThan(0);
    for (const owner of OWNERS) expect(trackedAll(owner).length, owner).toBeGreaterThan(0);
  });

  describe('controls, on made-up text', () => {
    const owner = 'apps/web/components/day/';
    const file = (body: string) => ({ [`${owner}x.test.tsx`]: body });
    it('a titled test whose callback calls expect is found', () => {
      expect(
        ownerTestFound('RG06', owner, file("it('RG06: late ✓', () => { expect(1).toBe(1); });")),
      ).toBe(true);
      expect(
        ownerTestFound('RG06', owner, file("test('RG06 x', async () => expect.assertions(0));")),
      ).toBe(true);
    });
    it('a skipped or todo title, an empty body, another id and a file outside the owner are not', () => {
      expect(
        ownerTestFound('RG06', owner, file("it.skip('RG06: x', () => { expect(1).toBe(1); });")),
      ).toBe(false);
      expect(ownerTestFound('RG06', owner, file("it.todo('RG06: x');"))).toBe(false);
      expect(ownerTestFound('RG06', owner, file("it('RG06: x', () => {});"))).toBe(false);
      expect(
        ownerTestFound('RG06', owner, file("it('RG060: x', () => { expect(1).toBe(1); });")),
      ).toBe(false);
      const outside = {
        'apps/web/components/x.test.tsx': "it('RG06: x', () => { expect(1).toBe(1); });",
      };
      expect(ownerTestFound('RG06', owner, outside)).toBe(false);
    });
    it('a titled test inside a skipped suite is not; inside a running suite it is', () => {
      const inside = (suite: string) =>
        file(`${suite}('day', () => { it('RG06: x', () => { expect(1).toBe(1); }); });`);
      expect(ownerTestFound('RG06', owner, inside('describe'))).toBe(true);
      for (const skipped of [
        'describe.skip',
        'describe.todo',
        'describe.skipIf(true)',
        'describe.runIf(false)',
        'describe.skip.each([1])',
        'describe.concurrent.skip',
      ])
        expect(ownerTestFound('RG06', owner, inside(skipped)), skipped).toBe(false);
      expect(
        ownerTestFound(
          'RG06',
          owner,
          file("test.skipIf(ci)('RG06: x', () => { expect(1).toBe(1); });"),
        ),
      ).toBe(false);
    });
  });
});

describe('the G1a release assertion (P70): off until the G1a release PR', () => {
  const files = () => trackedTexts('*owed.test.ts', ...OWNERS);

  // The flip is an owed line in `packages/shared/src/program/owed.test.ts` (P70); this inverted test
  // is the second reminder: it goes red once every fault is gone.
  it('is not met today, so the release PR is the one that turns it on (by asserting it is empty)', () => {
    expect(releaseFaults(rows, RG_REGISTER, CASES, files()).length).toBeGreaterThan(0);
  });

  it('control, on made-up text: an it.todo titled with a G1a id fails it; a G1b one does not', () => {
    const owed = (title: string) => ({ 'x/owed.test.ts': `it.todo('${title}');` });
    const allActive = RG_REGISTER.filter((e) => e.layer === 'action').map((e) => ({
      id: e.id,
      runners: ['real'] as const,
    }));
    const ownerTests = Object.fromEntries(
      RG_REGISTER.flatMap((e) =>
        e.layer === 'component' || e.layer === 'correction'
          ? [[`${e.owner}${e.id}.test.ts`, `it('${e.id}: x', () => { expect(1).toBe(1); });`]]
          : [],
      ),
    );
    expect(releaseFaults(rows, RG_REGISTER, allActive, ownerTests)).toEqual([]);
    expect(
      releaseFaults(rows, RG_REGISTER, allActive, {
        ...ownerTests,
        ...owed('RG48: the page half'),
      }),
    ).toEqual(['RG48: still owed in x/owed.test.ts']);
    expect(
      releaseFaults(rows, RG_REGISTER, allActive, { ...ownerTests, ...owed('RG12: later') }),
    ).toEqual([]);
    for (const api of ['test', 'describe'])
      expect(
        releaseFaults(rows, RG_REGISTER, allActive, {
          ...ownerTests,
          'x/owed.test.ts': `${api}.todo('RG10: x');`,
        }),
        api,
      ).toEqual(['RG10: still owed in x/owed.test.ts']);
  });
});
