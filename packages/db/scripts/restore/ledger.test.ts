import { describe, expect, it } from 'vitest';

import { redactedFailure } from '../corrections/redact';
import {
  clearRestore,
  idHex,
  LEDGER_ENTRY_HEADING,
  LEDGER_GRAINS,
  LEDGER_STATES,
  LedgerRefusal,
  parseLedger,
  type RestoreRequest,
} from './ledger';

/**
 * `OPS-3` PR 4a: the ledger reader and the restore's check (plan § 4; test plan item 4's ledger rows).
 *
 * Every refusal is asserted two ways: its reason (so a refusal for the wrong cause fails), and that
 * its message holds none of the fixture's ids, labels or prose (so a value-carrying message fails).
 */

// Fixture ids: canonical UUIDv7 shapes, made up for this file.
const H = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a01';
const ATHLETE = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a02';
const PROGRAM = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a03';
const OTHER_HOUSEHOLD = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a04';
const OUTSIDE = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a05';
const SOURCE = 'ep-quiet-meadow-482913';
const OLDER_SOURCE = 'ep-quiet-meadow-117204';
const PROSE = 'verified on the consent-form thread';

const VALUES = [H, ATHLETE, PROGRAM, OTHER_HOUSEHOLD, OUTSIDE, SOURCE, OLDER_SOURCE, PROSE];

function entry(...lines: string[]): string {
  return [LEDGER_ENTRY_HEADING, ...lines, ''].join('\n');
}

/** H's own entry, authorised for a restore from SOURCE. */
const H_ENTRY = entry(
  `target: household ${H} reversing`,
  `- Channel: ${PROSE}`,
  `- Target host (step 3): the production endpoint`,
  `source: ${SOURCE}`,
);

/** The 1-based line of the first line of `text` that is exactly `line`. */
function lineOf(text: string, line: string): number {
  const index = text.split('\n').indexOf(line);
  if (index < 0) throw new Error('fixture line not found');
  return index + 1;
}

function ledger(...entries: string[]): string {
  return ['# Deletion ledger', '', ...entries].join('\n');
}

function request(over: Partial<RestoreRequest> = {}): RestoreRequest {
  return { household: H, extractIds: [H, ATHLETE, PROGRAM], source: SOURCE, ...over };
}

/** The refusal `fn` throws: a `LedgerRefusal` whose message matches `reason` and carries no value. */
function refusal(fn: () => unknown, reason: RegExp): void {
  let caught: unknown;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  expect(caught, 'got: no error').toBeInstanceOf(LedgerRefusal);
  const message = (caught as Error).message;
  for (const value of VALUES) expect(message).not.toContain(value);
  expect(message).not.toContain(idHex(H));
  // A refusal passes the runner's redaction unchanged, so this message is what gets printed.
  expect(redactedFailure('restore', caught)).toBe(caught);
  expect(message).toMatch(reason);
}

describe('parseLedger', () => {
  it('splits entries by their heading and parses target, source and mentions', () => {
    const parsed = parseLedger(
      ledger(
        H_ENTRY,
        entry(
          `target: athlete ${ATHLETE} removed`,
          `- Requesting household: ${H}`,
          `- Kept copy: ${OUTSIDE}`,
        ),
      ),
    );
    expect(parsed.entries).toHaveLength(2);
    const [first, second] = parsed.entries;
    expect(first).toMatchObject({
      number: 1,
      line: 3,
      target: { grain: 'household', id: H, state: 'reversing', line: 4 },
      sources: [SOURCE],
      mentions: [],
    });
    expect(second).toMatchObject({
      number: 2,
      target: { grain: 'athlete', id: ATHLETE, state: 'removed' },
      sources: [],
      mentions: [
        { id: H, line: second!.line + 2 },
        { id: OUTSIDE, line: second!.line + 3 },
      ],
    });
  });

  it('reads every grain and every state, and CRLF line ends', () => {
    for (const grain of LEDGER_GRAINS) {
      for (const state of LEDGER_STATES) {
        const parsed = parseLedger(
          entry(`target: ${grain} ${H} ${state}`).replaceAll('\n', '\r\n'),
        );
        expect(parsed.entries[0]!.target).toMatchObject({ grain, state, id: H });
      }
    }
  });

  it('takes a heading with a suffix, and several source lines', () => {
    const parsed = parseLedger(
      [
        `${LEDGER_ENTRY_HEADING} 2026-12-09`,
        `target: household ${H} reversing`,
        `source: ${SOURCE}`,
        `source: ${OLDER_SOURCE}`,
      ].join('\n'),
    );
    expect(parsed.entries[0]!.sources).toEqual([SOURCE, OLDER_SOURCE]);
  });

  it('does not take prose that only starts with the word for a target or source line', () => {
    const parsed = parseLedger(
      entry(
        `target: household ${H} reversing`,
        'Target host (step 3): the production endpoint',
        'Targeted at the household section',
        'Source branch: cut before the apply',
      ),
    );
    expect(parsed.entries[0]!.sources).toEqual([]);
  });

  it('does not read a 40-digit commit hash as an id', () => {
    const parsed = parseLedger(
      entry(
        `target: household ${H} reversing`,
        '- Production pin: yes, 4e823ae79f0c1b2a3d4e5f60718293a4b5c6d7e8',
      ),
    );
    expect(parsed.entries[0]!.mentions).toEqual([]);
  });

  it('refuses a ledger with no entry', () => {
    refusal(() => parseLedger('# Deletion ledger\n\nnothing yet\n'), /holds no entry/);
    refusal(() => parseLedger(''), /holds no entry/);
  });

  it('refuses an entry with no target line, even when its prose holds a valid id', () => {
    refusal(
      () => parseLedger(ledger(H_ENTRY, entry(`- Household: ${OTHER_HOUSEHOLD}`, PROSE))),
      /^ledger: entry 2 \(line \d+\) has 0 target lines, not 1$/,
    );
  });

  it('refuses an entry with two target lines', () => {
    refusal(
      () =>
        parseLedger(
          entry(`target: household ${H} reversing`, `target: athlete ${ATHLETE} removed`),
        ),
      /^ledger: entry 1 \(line 1\) has 2 target lines, not 1$/,
    );
  });

  it.each([
    ['a space before the colon', `Target : household ${H} removed`],
    ['a capital', `Target: household ${H} removed`],
    ['a misspelled state', `target: household ${H} remvoed`],
    ['an unknown grain', `target: family ${H} removed`],
    ['no colon', `target household ${H} removed`],
    ['a list bullet', `- target: household ${H} removed`],
    ['emphasis', `**target**: household ${H} removed`],
    ['a trailing word', `target: household ${H} removed today`],
    ['two spaces', `target:  household ${H} removed`],
    ['the plural', `targets: household ${H} removed`],
    ['a missing id', 'target: household removed'],
    ['an id that is not a uuid', 'target: household h-1 removed'],
  ])('refuses a target line with %s, by its line number', (_, line) => {
    const text = ledger(entry(`target: household ${H} reversing`), entry(line));
    refusal(
      () => parseLedger(text),
      new RegExp(
        `^ledger: line ${lineOf(text, line)} starts like a target line but does not parse$`,
      ),
    );
  });

  it.each([
    ['a capital', `Source: ${SOURCE}`],
    ['a value that is not an endpoint label', 'source: main'],
    ['an upper-case label', `source: ${SOURCE.toUpperCase()}`],
    ['no colon', `source ${SOURCE}`],
    ['two labels', `source: ${SOURCE} ${OLDER_SOURCE}`],
  ])('refuses a source line with %s', (_, line) => {
    refusal(
      () => parseLedger(entry(`target: household ${H} reversing`, line)),
      /^ledger: line 3 starts like a source line but does not parse$/,
    );
  });

  it('refuses a target or source line before the first entry', () => {
    refusal(
      () => parseLedger(`target: household ${H} removed\n${H_ENTRY}`),
      /^ledger: line 1 is a target line before the first entry$/,
    );
    refusal(
      () => parseLedger(`source: ${SOURCE}\n${H_ENTRY}`),
      /^ledger: line 1 is a source line before the first entry$/,
    );
  });

  it.each([
    ['another level', `## ${LEDGER_ENTRY_HEADING.replace(/^#+ /, '')}`],
    ['another case', LEDGER_ENTRY_HEADING.toUpperCase()],
    ['no space after the marks', LEDGER_ENTRY_HEADING.replace('# ', '#')],
    ['a suffix with no space', `${LEDGER_ENTRY_HEADING}:`],
  ])('refuses an entry heading at %s', (_, heading) => {
    const text = `${H_ENTRY}\n${heading}\ntarget: athlete ${ATHLETE} removed\n`;
    refusal(
      () => parseLedger(text),
      new RegExp(`^ledger: line ${lineOf(text, heading)} is an entry heading not written exactly$`),
    );
  });

  it.each([
    ['upper case', H.toUpperCase()],
    ['no dashes', H.replaceAll('-', '')],
    [
      'dashes misplaced',
      `${H.replaceAll('-', '').slice(0, 12)}-${H.replaceAll('-', '').slice(12)}`,
    ],
    ['braces kept, case mixed', `{${H.slice(0, 9)}${H.slice(9).toUpperCase()}}`],
  ])('refuses an id written in %s anywhere, by its line number', (_, id) => {
    const text = ledger(H_ENTRY, entry(`target: athlete ${ATHLETE} removed`, `- Kept: ${id}`));
    refusal(
      () => parseLedger(text),
      new RegExp(
        `^ledger: line ${lineOf(text, `- Kept: ${id}`)} holds an id that is not canonical \\(lower case, dashed\\)$`,
      ),
    );
    // Before the first entry too: the rule is the whole file's.
    refusal(
      () => parseLedger(`${id}\n${H_ENTRY}`),
      /^ledger: line 1 holds an id that is not canonical/,
    );
  });
});

describe('clearRestore', () => {
  it("clears a restore of the household's reversing entry from a source on that entry", () => {
    const text = ledger(
      H_ENTRY,
      entry(`target: athlete ${OUTSIDE} removed`, `- Requesting household: ${H}`),
      entry(`target: program ${PROGRAM} reversed`),
    );
    const clearance = clearRestore(parseLedger(text), request());
    expect(clearance).toEqual({
      household: H,
      source: SOURCE,
      entry: 1,
      mentions: [{ entry: 2, line: lineOf(text, `- Requesting household: ${H}`) }],
    });
  });

  it('matches by hex, so an id given to the check in upper case is the same id', () => {
    const parsed = parseLedger(ledger(H_ENTRY, entry(`target: athlete ${ATHLETE} removed`)));
    expect(
      clearRestore(parsed, request({ household: H.toUpperCase(), extractIds: [] })).household,
    ).toBe(H);
    refusal(
      () => clearRestore(parsed, request({ extractIds: [ATHLETE.toUpperCase()] })),
      /^ledger: entry 2: a athlete line in the extract is removed$/,
    );
  });

  it('allows a settled earlier deletion and restore of the same household', () => {
    const parsed = parseLedger(ledger(entry(`target: household ${H} reversed`), H_ENTRY));
    expect(clearRestore(parsed, request()).entry).toBe(2);
  });

  it('refuses when the household has no target line (the wrong ledger)', () => {
    const parsed = parseLedger(
      ledger(
        entry(
          `target: household ${OTHER_HOUSEHOLD} reversing`,
          `- Mentions ${H}`,
          `source: ${SOURCE}`,
        ),
      ),
    );
    refusal(() => clearRestore(parsed, request()), /^ledger: the household has no target line$/);
  });

  it.each(['removed', 'renamed', 'pending'] as const)(
    "refuses when the household's line is %s (not yet authorised)",
    (state) => {
      const parsed = parseLedger(
        ledger(entry(`target: household ${H} ${state}`, `source: ${SOURCE}`)),
      );
      refusal(
        () => clearRestore(parsed, request()),
        new RegExp(`^ledger: entry 1: the household's line is ${state}, not reversing$`),
      );
    },
  );

  it("refuses when the household's only line is reversed already", () => {
    const parsed = parseLedger(
      ledger(entry(`target: household ${H} reversed`, `source: ${SOURCE}`)),
    );
    refusal(
      () => clearRestore(parsed, request()),
      /reversed already: there is nothing to restore$/,
    );
  });

  it('refuses two reversing lines for the household', () => {
    const parsed = parseLedger(ledger(H_ENTRY, H_ENTRY));
    refusal(
      () => clearRestore(parsed, request()),
      /^ledger: the household has 2 reversing lines, not 1$/,
    );
  });

  it('refuses the household named at another grain', () => {
    const parsed = parseLedger(ledger(H_ENTRY, entry(`target: athlete ${H} reversed`)));
    refusal(
      () => clearRestore(parsed, request()),
      /^ledger: entry 2 names the household at athlete grain$/,
    );
  });

  it.each([
    ['athlete', ATHLETE, 'removed'],
    ['program', PROGRAM, 'removed'],
    ['athlete', ATHLETE, 'pending'],
    ['program', PROGRAM, 'renamed'],
  ] as const)('refuses a %s line in the extract that is %s', (grain, id, state) => {
    const parsed = parseLedger(ledger(H_ENTRY, entry(`target: ${grain} ${id} ${state}`)));
    refusal(
      () => clearRestore(parsed, request()),
      new RegExp(`^ledger: entry 2: a ${grain} line in the extract is ${state}$`),
    );
  });

  it("refuses another reversing line in the extract: only the household's may be", () => {
    const parsed = parseLedger(ledger(H_ENTRY, entry(`target: athlete ${ATHLETE} reversing`)));
    refusal(
      () => clearRestore(parsed, request()),
      /^ledger: entry 2: a athlete line in the extract is reversing; only the household's may be$/,
    );
  });

  it('ignores a target line outside the extract, in any state', () => {
    const lines = LEDGER_STATES.map((s) => entry(`target: athlete ${OUTSIDE} ${s}`));
    expect(clearRestore(parseLedger(ledger(H_ENTRY, ...lines)), request()).entry).toBe(1);
  });

  it("refuses a source that is not on the household's entry", () => {
    const parsed = parseLedger(
      ledger(
        H_ENTRY,
        entry(`target: household ${OTHER_HOUSEHOLD} removed`, `source: ${OLDER_SOURCE}`),
      ),
    );
    refusal(
      () => clearRestore(parsed, request({ source: OLDER_SOURCE })),
      /^ledger: the source is not on the household's entry \(entry 1\)$/,
    );
  });

  it('refuses a source that is not an endpoint label', () => {
    const parsed = parseLedger(ledger(H_ENTRY));
    refusal(
      () => clearRestore(parsed, request({ source: `postgres://u:p@${SOURCE}.neon.tech/db` })),
      /^ledger: the source is not an endpoint label$/,
    );
  });

  it('refuses an id given to the check that is not a UUID', () => {
    const parsed = parseLedger(ledger(H_ENTRY));
    refusal(
      () => clearRestore(parsed, request({ household: PROSE })),
      /^ledger: an id given to the check is not a UUID$/,
    );
    refusal(
      () => clearRestore(parsed, request({ extractIds: [H, `${ATHLETE}x`] })),
      /^ledger: an id given to the check is not a UUID$/,
    );
    // No dashes is not the repo's uuid shape, so the check refuses it rather than guess.
    refusal(
      () => clearRestore(parsed, request({ household: H.replaceAll('-', '') })),
      /^ledger: an id given to the check is not a UUID$/,
    );
  });
});
