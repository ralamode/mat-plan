import { describe, expect, it } from 'vitest';

import { ACCEPTING_PROOFS, lastDeployRules, parseEntries } from './last-deploy';

const KNOWN = new Set(['entries', 'profiles']);
const PROOF = ACCEPTING_PROOFS[0]!;
const OTHER = ACCEPTING_PROOFS[1]!;
const ROWS = [
  { table: 'entries', key: 'entries_old_fk' },
  { table: 'entries', key: 'entries_new_fk' },
  { table: 'item_notes', key: 'item_notes_fk' },
];
const keysLeft = (rules: ReturnType<typeof lastDeployRules>) =>
  rules.knownRows(ROWS, (r) => r).map((r) => r.key);
const quiet = () => {};

describe('lastDeployRules', () => {
  it('changes nothing in an ordinary run', () => {
    const rules = lastDeployRules(null, KNOWN, quiet);
    expect(keysLeft(rules)).toEqual(ROWS.map((r) => r.key));
    expect(rules.accepts(PROOF, true)).toBe(false);
    expect(() => rules.assertAllMet()).not.toThrow();
  });

  it("leaves out only an unknown table's rows when no entry is given", () => {
    const lines: string[] = [];
    const rules = lastDeployRules([], KNOWN, (l) => lines.push(l));
    expect(keysLeft(rules)).toEqual(['entries_old_fk', 'entries_new_fk']);
    keysLeft(rules);
    expect(lines).toEqual([
      'last-deploy: table item_notes is new to this code, so the lists leave it out',
    ]);
    expect(rules.accepts(PROOF, true)).toBe(false);
  });

  it('leaves out a named key, and only that one', () => {
    const rules = lastDeployRules(
      [{ kind: 'key', name: 'entries_new_fk', why: 'w' }],
      KNOWN,
      quiet,
    );
    expect(() => rules.assertAllMet()).toThrow('every entry in the file matches');
    expect(keysLeft(rules)).toEqual(['entries_old_fk']);
    expect(() => rules.assertAllMet()).not.toThrow();
  });

  it("does not count an unknown table's key as met", () => {
    const rules = lastDeployRules([{ kind: 'key', name: 'item_notes_fk', why: 'w' }], KNOWN, quiet);
    keysLeft(rules);
    expect(() => rules.assertAllMet()).toThrow('every entry in the file matches');
  });

  it('accepts a named proof only in the changed state', () => {
    const rules = lastDeployRules([{ kind: 'proof', name: PROOF, why: 'w' }], KNOWN, quiet);
    expect(rules.accepts(PROOF, false)).toBe(false);
    expect(rules.accepts(OTHER, true)).toBe(false);
    expect(() => rules.assertAllMet()).toThrow('every entry in the file matches');
    expect(rules.accepts(PROOF, true)).toBe(true);
    expect(() => rules.assertAllMet()).not.toThrow();
  });
});

describe('parseEntries', () => {
  const parse = (value: unknown) =>
    parseEntries(JSON.stringify(value), new Set(['entries_old_fk']));

  it('reads a key and a proof', () => {
    expect(
      parse([
        { key: 'entries_new_fk', why: 'a' },
        { proof: PROOF, why: 'b' },
      ]),
    ).toEqual([
      { kind: 'key', name: 'entries_new_fk', why: 'a' },
      { kind: 'proof', name: PROOF, why: 'b' },
    ]);
  });

  it.each([
    ['an empty list', [], 'at least one entry'],
    ['not a list', { key: 'k', why: 'w' }, 'at least one entry'],
    ['no why', [{ key: 'k' }], 'nothing else'],
    ['a blank why', [{ key: 'k', why: ' ' }], 'not empty'],
    ['both kinds', [{ key: 'k', proof: PROOF, why: 'w' }], 'nothing else'],
    ['an unknown proof', [{ proof: 'no-such-proof', why: 'w' }], 'on main first'],
    ['a key the schema declares', [{ key: 'entries_old_fk', why: 'w' }], 'is not new'],
    [
      'one name twice',
      [
        { key: 'k', why: 'w' },
        { key: 'k', why: 'w' },
      ],
      'named twice',
    ],
  ])('refuses %s', (_, value, message) => {
    expect(() => parse(value)).toThrow(message);
  });
});
