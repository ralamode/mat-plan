import { inspect } from 'node:util';

import { describe, expect, expectTypeOf, it } from 'vitest';

import { redactedFailure } from '../corrections/redact';
import {
  assertCleared,
  clearRestore,
  HOUSEHOLD_ONLY_STATES,
  LEDGER_ENTRY_HEADING,
  LEDGER_GRAINS,
  LEDGER_STATES,
  LedgerClearance,
  LedgerRefusal,
  parseLedger,
  RECORDED_ONLY_GRAINS,
  type RestoreExtractIds,
  type RestoreRequest,
} from './ledger';

/**
 * `OPS-3` PR 4a: the ledger reader and the restore's check (plan § 4; test plan item 4's ledger rows).
 *
 * Every refusal is asserted two ways: its reason (so a refusal for the wrong cause fails), and that
 * its message holds none of the fixture's ids, labels or prose in any spelling, nor any UUID-shaped
 * text at all (so a value-carrying message fails).
 */

// Fixture ids: canonical UUIDv7 shapes, made up for this file.
const H = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a01';
const ATHLETE = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a02';
const PROGRAM = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a03';
const OTHER_HOUSEHOLD = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a04';
const OUTSIDE = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a05';
const WORKOUT = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a06';
/** A membership's public id: no extract holds one. */
const MEMBER = '0193a6f0-1c2d-7e3f-8a4b-5c6d7e8f9a07';
const SOURCE = 'ep-quiet-meadow-482913';
const OLDER_SOURCE = 'ep-quiet-meadow-117204';
const PROSE = 'confirmed at the owner sign-in address';
/** The requester's address a household entry holds until its held branch is deleted. */
const ADDRESS = 'owner@example.com';

const IDS = [H, ATHLETE, PROGRAM, OTHER_HOUSEHOLD, OUTSIDE, WORKOUT, MEMBER];
const VALUES = [...IDS, SOURCE, OLDER_SOURCE, PROSE, ADDRESS];

function entry(...lines: string[]): string {
  return [LEDGER_ENTRY_HEADING, ...lines, ''].join('\n');
}

/** H's own entry, authorised for a restore from SOURCE. */
const H_ENTRY = entry(
  `target: household ${H} reversing`,
  `- Requester's address (step 0): ${ADDRESS}, ${PROSE}`,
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

const EXTRACT: RestoreExtractIds = {
  household: [H],
  athlete: [ATHLETE],
  program: [PROGRAM],
  workout: [WORKOUT],
  item: [],
};

function request(over: Partial<RestoreRequest> = {}): RestoreRequest {
  return { household: H, extract: EXTRACT, source: SOURCE, ...over };
}

function extract(
  over: Partial<Record<keyof RestoreExtractIds, Iterable<string>>>,
): RestoreExtractIds {
  return { ...EXTRACT, ...over };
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
  const folded = message.toLowerCase();
  for (const value of VALUES) expect(folded).not.toContain(value.toLowerCase());
  for (const id of IDS) expect(folded).not.toContain(id.replaceAll('-', ''));
  expect(message).not.toMatch(/[0-9a-f]{8}-?[0-9a-f]{4}/i);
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

  it('reads every grain in every state it may hold, and CRLF line ends', () => {
    const householdOnly: readonly string[] = HOUSEHOLD_ONLY_STATES;
    for (const grain of [...LEDGER_GRAINS, ...RECORDED_ONLY_GRAINS]) {
      for (const state of LEDGER_STATES) {
        if (grain !== 'household' && householdOnly.includes(state)) continue;
        const parsed = parseLedger(
          entry(`target: ${grain} ${H} ${state}`).replaceAll('\n', '\r\n'),
        );
        expect(parsed.entries[0]!.target).toMatchObject({ grain, state, id: H });
      }
    }
  });

  it('takes a heading with a date suffix and several source lines', () => {
    const parsed = parseLedger(
      [
        `${LEDGER_ENTRY_HEADING} 2026-12-10`,
        `target: household ${H} reversing`,
        `source: ${SOURCE}`,
        `source: ${OLDER_SOURCE}`,
      ].join('\n'),
    );
    expect(parsed.entries[0]!.sources).toEqual([SOURCE, OLDER_SOURCE]);
    expect(parsed.entries[0]!.mentions).toEqual([]);
  });

  it.each([
    ['a bare id', `${LEDGER_ENTRY_HEADING} for ${OUTSIDE}`],
    ['a target written onto it', `${LEDGER_ENTRY_HEADING} target: athlete ${ATHLETE} reversed`],
    ['an id after a colon', `${LEDGER_ENTRY_HEADING} target:athlete:${ATHLETE}:removed`],
  ])('refuses an entry heading holding %s', (_, heading) => {
    // Codex round 1 (held at P1): an id on the heading was a mention, so a target written there with
    // the household's own line below it cleared a restore of that id.
    refusal(
      () =>
        parseLedger(`${H_ENTRY}${heading}
target: athlete ${OUTSIDE} removed
`),
      /^ledger: line 6 is an entry heading holding an id; ids go on their own lines$/,
    );
  });

  it('takes a leading byte-order mark', () => {
    expect(parseLedger(`\uFEFF${H_ENTRY}`).entries).toHaveLength(1);
  });

  it('does not take the prose fields, or a word that only starts like target', () => {
    const parsed = parseLedger(
      entry(
        `target: household ${H} reversing`,
        'Target host (step 3): the production endpoint',
        '- **Target host**: the production endpoint',
        'Targeted at the household section',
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
    refusal(
      () => parseLedger('# Deletion ledger\n\n## Delete after 2026-12-17\n'),
      /holds no entry/,
    );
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
    ['a misspelled member grain', `target: memebr ${H} removed`],
    ['the plural of the member grain', `target: members ${H} removed`],
    ['no colon', `target household ${H} removed`],
    ['a list bullet', `- target: household ${H} removed`],
    ['an ordered-list marker', `1. target: household ${H} removed`],
    ['a table pipe', `| target: household ${H} removed |`],
    ['an HTML comment', `<!-- target: household ${H} removed -->`],
    ['emphasis', `**target**: household ${H} removed`],
    ['a dash for the colon', `target- household ${H} removed`],
    ['a semicolon for the colon', `target; household ${H} removed`],
    ['an equals sign for the colon', `target = household ${H} removed`],
    ['a full-width colon', `target\uFF1A household ${H} removed`],
    ['full-width letters', `\uFF54\uFF41\uFF52\uFF47\uFF45\uFF54: household ${H} removed`],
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

  // The keyword claim on its own: each line's state is misspelled, so the id-then-state claim
  // (round 2) cannot see it, and only the first word decides.
  it.each([
    ['no colon', `target household ${H} remvoed`],
    ['a dash for the colon', `target- household ${H} remvoed`],
    ['a semicolon for the colon', `target; household ${H} remvoed`],
    ['an ordered-list marker', `1. target: household ${H} remvoed`],
    ['a table pipe', `| target: household ${H} remvoed |`],
    ['an HTML comment', `<!-- target: household ${H} remvoed -->`],
    ['full-width letters', `ｔａｒｇｅｔ: household ${H} remvoed`],
  ])('refuses a target line by its first word alone, with %s', (_, line) => {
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
    ['a pooled endpoint', `source: ${SOURCE}-pooler`],
    ['no colon', `source ${SOURCE}`],
    ['two labels', `source: ${SOURCE} ${OLDER_SOURCE}`],
    ['prose that starts with the word', 'Source branch: cut before the apply'],
  ])('refuses a source line with %s', (_, line) => {
    refusal(
      () => parseLedger(entry(`target: household ${H} reversing`, line)),
      /^ledger: line 3 starts like a source line but does not parse$/,
    );
  });

  it("pins the household-only states to the runbook's two", () => {
    // A contract pin (AGENTS.md): the cases below iterate the constant, so they cannot see it shrink.
    expect(HOUSEHOLD_ONLY_STATES).toEqual(['reversing', 'reversed']);
  });

  it.each(
    [...LEDGER_GRAINS, ...RECORDED_ONLY_GRAINS]
      .filter((grain) => grain !== 'household')
      .flatMap((grain) => HOUSEHOLD_ONLY_STATES.map((state) => [grain, state] as const)),
  )("refuses a %s line in state %s: only the household's own line may be", (grain, state) => {
    // #985's reviews, P2 outside its diff: the reader once cleared `target: athlete <id> reversed`.
    const line = `target: ${grain} ${ATHLETE} ${state}`;
    const text = ledger(H_ENTRY, entry(line));
    refusal(
      () => parseLedger(text),
      new RegExp(
        `^ledger: line ${lineOf(text, line)} is in state ${state}; reversing and reversed are written only on the household's own line$`,
      ),
    );
  });

  it.each([
    ['an entry written before the format', `Profile public_id: ${ATHLETE}`],
    ['a bare id', ATHLETE],
    ['prose with no id', 'Outcome: waiting'],
    ['an id in a heading', `## Delete after ${ATHLETE}`],
    ['a deeper heading', '#### Notes'],
    ['an indented heading (Markdown code)', '    ## December'],
    ['a closed comment', '<!-- a note -->'],
  ])('refuses %s above the first entry', (_, line) => {
    // #985's reviews, P2 outside its diff: an id above the first heading was dropped silently.
    refusal(
      () =>
        parseLedger(`# Deletion ledger

${line}
${H_ENTRY}`),
      /^ledger: line 3 is above the first entry; only a heading with no id may be$/,
    );
  });

  it('allows blank lines and # or ## headings above the first entry', () => {
    const text = `# Deletion ledger
  
## Delete after 2026-12-17

${H_ENTRY}`;
    expect(parseLedger(text).entries).toHaveLength(1);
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
    ['a misspelling at the entry level', `${LEDGER_ENTRY_HEADING.replace(/entry$/, 'entyr')}`],
    ['another word at the entry level', `${LEDGER_ENTRY_HEADING.replace(/ .*$/, '')} Notes`],
    ['no heading marks', LEDGER_ENTRY_HEADING.replace(/^#+ /, '')],
    ['emphasis instead of heading marks', `**${LEDGER_ENTRY_HEADING.replace(/^#+ /, '')}**`],
  ])('refuses a heading with %s', (_, heading) => {
    const text = `${H_ENTRY}\n${heading}\ntarget: athlete ${ATHLETE} removed\n`;
    refusal(
      () => parseLedger(text),
      new RegExp(
        `^ledger: line ${lineOf(text, heading)} is written like the entry heading but is not it$`,
      ),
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
    ['an invalid version', `${H.slice(0, 14)}0${H.slice(15)}`],
  ])('refuses an id written with %s anywhere, by its line number', (_, id) => {
    const text = ledger(H_ENTRY, entry(`target: athlete ${ATHLETE} removed`, `- Kept: ${id}`));
    refusal(
      () => parseLedger(text),
      new RegExp(
        `^ledger: line ${lineOf(text, `- Kept: ${id}`)} holds an id that is not a canonical UUID \\(lower case, dashed, a valid version\\)$`,
      ),
    );
    // Before the first entry too: the rule is the whole file's.
    refusal(
      () => parseLedger(`${id}\n${H_ENTRY}`),
      /^ledger: line 1 holds an id that is not a canonical UUID/,
    );
  });

  it.each([
    ['a zero-width space', '\u200B'],
    ['a zero-width joiner', '\u200D'],
    ['a right-to-left mark', '\u200F'],
    ['a line separator', '\u2028'],
    ['a paragraph separator', '\u2029'],
    ['a NUL', '\u0000'],
    ['a soft hyphen', '\u00AD'],
    ['a combining grapheme joiner', '\u034F'],
    ['a variation selector', '\uFE0F'],
    ['a supplementary variation selector', '\u{E0100}'],
    ['a Hangul filler', '\u3164'],
    ['a Hangul choseong filler', '\u115F'],
    ['a halfwidth Hangul filler', '\uFFA0'],
    ['a vertical tab', '\u000B'],
  ])('refuses a line holding %s, by its line number', (_, char) => {
    const line = `tar${char}get: athlete ${ATHLETE} removed`;
    const text = ledger(H_ENTRY, `${LEDGER_ENTRY_HEADING}`, line);
    refusal(
      () => parseLedger(text),
      new RegExp(`^ledger: line ${lineOf(text, line)} holds an invisible or control character$`),
    );
  });

  it('reads a lone carriage return as a line end, so a target line after one is still seen', () => {
    // Codex round 1, P0: a bare CR once hid this target line inside the prose line before it.
    refusal(
      () => parseLedger(`${H_ENTRY}- Notes: confirmed\rtarget: athlete ${ATHLETE} removed\n`),
      /^ledger: entry 1 \(line 1\) has 2 target lines, not 1$/,
    );
  });

  it.each(['```', '~~~', '```text'])('refuses a code fence (%s)', (fence) => {
    // Codex round 1: a fenced example once supplied a source the entry did not hold.
    const text = `${entry(`target: household ${H} reversing`)}${fence}\nsource: ${SOURCE}\n${fence}\n`;
    refusal(
      () => parseLedger(text),
      /^ledger: line \d+ opens or closes a code block; the ledger holds none$/,
    );
  });

  it('refuses two typos together: a misspelled heading and a mistyped target line', () => {
    // Correctness round 1, P1: the pair once read as prose inside the entry above.
    refusal(
      () =>
        parseLedger(
          ledger(
            H_ENTRY,
            `${LEDGER_ENTRY_HEADING.replace(/entry$/, 'entyr')}`,
            `target- athlete ${ATHLETE} removed`,
          ),
        ),
      /is written like the entry heading but is not it$/,
    );
    refusal(
      () =>
        parseLedger(
          ledger(entry(`target: household ${H} reversed`, `target; athlete ${ATHLETE} removed`)),
        ),
      /starts like a target line but does not parse$/,
    );
  });
});

describe('parseLedger, round 2', () => {
  it.each([
    ['a misspelled keyword', `traget: athlete ${ATHLETE} removed`],
    ['a transposed keyword', `tagret: athlete ${ATHLETE} removed`],
    ['no keyword at all', `- ${ATHLETE} removed`],
    ['prose around the id and state', `the athlete ${ATHLETE} (removed) on request`],
  ])('refuses %s: an id followed by a state is a target line', (_, line) => {
    // Correctness round 2, P1: with a lost heading, this line once read as a mention of entry 1.
    const text = ledger(H_ENTRY, `## Ledgr entry`, line);
    refusal(
      () => parseLedger(text),
      new RegExp(
        `^ledger: line ${lineOf(text, line)} starts like a target line but does not parse$`,
      ),
    );
  });

  it('still reads a mention with no state after its id as prose', () => {
    const parsed = parseLedger(
      entry(
        `target: household ${H} reversing`,
        `- Requesting household: ${OUTSIDE}`,
        `- Kept: ${OUTSIDE}, kept`,
      ),
    );
    expect(parsed.entries[0]!.mentions.map((m) => m.id)).toEqual([OUTSIDE, OUTSIDE]);
  });

  it.each([
    ['an indented target line', `    target: athlete ${ATHLETE} removed`, 'target'],
    ['an indented source line', `    source: ${SOURCE}`, 'source'],
    ['a tab-indented source line', `\tsource: ${SOURCE}`, 'source'],
  ])('refuses %s: a claimed line is read from column 0', (_, line, kind) => {
    // Correctness round 2, P2: an indented code block once counted as live lines.
    const text = `${entry(`target: household ${H} reversing`)}\n${line}\n`;
    refusal(
      () => parseLedger(text),
      new RegExp(
        `^ledger: line ${lineOf(text, line)} starts like a ${kind} line but does not parse$`,
      ),
    );
  });

  it('refuses an indented entry heading: it does not open an entry', () => {
    // Correctness round 3, P2: an indented heading once opened a second entry.
    const heading = `    ${LEDGER_ENTRY_HEADING}`;
    const text = ledger(H_ENTRY, heading, `target: athlete ${ATHLETE} removed`);
    refusal(
      () => parseLedger(text),
      new RegExp(
        `^ledger: line ${lineOf(text, heading)} is written like the entry heading but is not it$`,
      ),
    );
  });

  it('refuses a comment opened and not closed on its line', () => {
    const text = `${H_ENTRY}<!-- revoked:\n${entry(`target: athlete ${ATHLETE} removed`)}-->\n`;
    refusal(() => parseLedger(text), /^ledger: line \d+ opens a comment it does not close$/);
    // A comment closed on its own line is prose.
    expect(parseLedger(`${H_ENTRY}<!-- a note -->\n`).entries).toHaveLength(1);
  });
});

describe('clearRestore', () => {
  it("clears a restore of the household's reversing entry from a source on that entry", () => {
    const text = ledger(
      H_ENTRY,
      entry(
        `target: athlete ${OUTSIDE} removed`,
        `- Requesting household: ${H}`,
        `- Kept copy: ${OTHER_HOUSEHOLD}`,
      ),
    );
    const clearance = clearRestore(text, request());
    expect(clearance).toBeInstanceOf(LedgerClearance);
    expect({ ...clearance }).toEqual({
      household: H,
      source: SOURCE,
      entry: 1,
      extract: {
        household: [H],
        athlete: [ATHLETE],
        program: [PROGRAM],
        workout: [WORKOUT],
        item: [],
      },
      // Only the mention of an id being restored is reported: OTHER_HOUSEHOLD is not in the extract.
      mentions: [{ entry: 2, line: lineOf(text, `- Requesting household: ${H}`) }],
    });
    expect(Object.isFrozen(clearance)).toBe(true);
    expect(Object.isFrozen(clearance.extract)).toBe(true);
    expect(Object.isFrozen(clearance.extract.athlete)).toBe(true);
    expect(Object.isFrozen(clearance.mentions)).toBe(true);
  });

  it('is the only way to a clearance: a copy, a spread or a direct construction is refused', () => {
    const clearance = clearRestore(ledger(H_ENTRY), request());
    expect(() => assertCleared(clearance)).not.toThrow();
    refusal(
      () => assertCleared({ ...clearance }),
      /^ledger: no clearance from the ledger check was given$/,
    );
    refusal(
      () => assertCleared(JSON.parse(JSON.stringify(clearance))),
      /^ledger: no clearance from the ledger check was given$/,
    );
    refusal(
      () => new LedgerClearance(Symbol('ledger clearance'), { ...clearance }),
      /^ledger: a clearance was not issued by the ledger check$/,
    );
    // The type is nominal: a spread of a real one does not type as one.
    expectTypeOf({ ...clearance }).not.toEqualTypeOf<LedgerClearance>();
  });

  it('prints counts only: no id or label through JSON or inspect', () => {
    // Privacy round 2, P2: the clearance holds the household's whole id set.
    const clearance = clearRestore(ledger(H_ENTRY), request());
    for (const printed of [
      JSON.stringify(clearance),
      inspect(clearance),
      `${inspect({ clearance })}`,
    ]) {
      expect(printed).not.toMatch(/[0-9a-f]{8}-?[0-9a-f]{4}/i);
      expect(printed).not.toContain(SOURCE);
    }
    expect(JSON.parse(JSON.stringify(clearance))).toEqual({
      entry: 1,
      ids: { household: 1, athlete: 1, program: 1, workout: 1, item: 0 },
      mentions: 0,
    });
  });

  it('keeps its brand check private: there is no static to overwrite', () => {
    // Security round 2, P2: a writable static once let any importer turn the check off.
    expect(Object.getOwnPropertyNames(LedgerClearance)).not.toContain('isCleared');
    refusal(() => assertCleared({}), /^ledger: no clearance from the ledger check was given$/);
  });

  it('reads the source once, so the record holds the label that was checked', () => {
    // Security round 2, P2: a getter once answered one label to the checks and another to the record.
    let reads = 0;
    const answers = [SOURCE, OLDER_SOURCE];
    const tricky = {
      household: H,
      extract: EXTRACT,
      get source() {
        return answers[Math.min(reads++, 1)]!;
      },
    };
    expect(clearRestore(ledger(H_ENTRY), tricky).source).toBe(SOURCE);
    expect(reads).toBe(1);
  });

  it('reads the extract once per grain, so a generator is not consumed twice', () => {
    function* athletes() {
      yield ATHLETE;
    }
    const text = ledger(H_ENTRY, entry(`target: athlete ${ATHLETE} removed`));
    refusal(
      () => clearRestore(text, request({ extract: extract({ athlete: athletes() }) })),
      /^ledger: entry 2: an athlete line in the extract is removed$/,
    );
  });

  it("refuses an extract whose household ids are not exactly the household's", () => {
    // Correctness, security and privacy round 1: an empty extract once cleared.
    const text = ledger(H_ENTRY, entry(`target: program ${PROGRAM} removed`));
    for (const household of [[], [OTHER_HOUSEHOLD], [H, OTHER_HOUSEHOLD], [H, H]]) {
      refusal(
        () => clearRestore(text, request({ extract: extract({ household }) })),
        /^ledger: the extract's household ids are not exactly the household$/,
      );
    }
  });

  it('checks every grain of the extract, workouts and items included', () => {
    for (const [grain, line] of [
      ['workout', `target: workout ${WORKOUT} removed`],
      ['item', `target: item ${OUTSIDE} removed`],
    ] as const) {
      refusal(
        () =>
          clearRestore(
            ledger(H_ENTRY, entry(line)),
            request({ extract: extract({ item: [OUTSIDE] }) }),
          ),
        new RegExp(`^ledger: entry 2: an? ${grain} line in the extract is removed$`),
      );
    }
  });

  it('matches by hex, so an id given to the check in upper case is the same id', () => {
    const text = ledger(H_ENTRY, entry(`target: athlete ${ATHLETE} removed`));
    expect(
      clearRestore(
        text,
        request({
          household: H.toUpperCase(),
          extract: extract({ household: [H.toUpperCase()], athlete: [] }),
        }),
      ).household,
    ).toBe(H);
    refusal(
      () => clearRestore(text, request({ extract: extract({ athlete: [ATHLETE.toUpperCase()] }) })),
      /^ledger: entry 2: an athlete line in the extract is removed$/,
    );
  });

  it('allows a settled earlier deletion and restore of the same household', () => {
    expect(
      clearRestore(ledger(entry(`target: household ${H} reversed`), H_ENTRY), request()).entry,
    ).toBe(2);
  });

  it("refuses the household's reversed line after its reversing one", () => {
    refusal(
      () => clearRestore(ledger(H_ENTRY, entry(`target: household ${H} reversed`)), request()),
      /^ledger: entry 2: the household's reversed line comes after its reversing one$/,
    );
  });

  it('refuses when the household has no target line (the wrong ledger)', () => {
    const text = ledger(
      entry(
        `target: household ${OTHER_HOUSEHOLD} reversing`,
        `- Mentions ${H}`,
        `source: ${SOURCE}`,
      ),
    );
    refusal(() => clearRestore(text, request()), /^ledger: the household has no target line$/);
  });

  it.each(['removed', 'renamed', 'pending'] as const)(
    "refuses when the household's line is %s (not yet authorised)",
    (state) => {
      refusal(
        () =>
          clearRestore(
            ledger(entry(`target: household ${H} ${state}`, `source: ${SOURCE}`)),
            request(),
          ),
        new RegExp(`^ledger: entry 1: the household's line is ${state}, not reversing$`),
      );
    },
  );

  it("refuses when the household's only line is reversed already", () => {
    refusal(
      () =>
        clearRestore(
          ledger(entry(`target: household ${H} reversed`, `source: ${SOURCE}`)),
          request(),
        ),
      /reversed already: there is nothing to restore$/,
    );
  });

  it('refuses two reversing lines for the household', () => {
    refusal(
      () => clearRestore(ledger(H_ENTRY, H_ENTRY), request()),
      /^ledger: the household has 2 reversing lines, not 1$/,
    );
  });

  it('refuses the household named at another grain', () => {
    refusal(
      () => clearRestore(ledger(H_ENTRY, entry(`target: athlete ${H} removed`)), request()),
      /^ledger: entry 2 names the household at athlete grain$/,
    );
  });

  it.each([
    ['athlete', ATHLETE, 'removed'],
    ['program', PROGRAM, 'removed'],
    ['athlete', ATHLETE, 'pending'],
    ['program', PROGRAM, 'renamed'],
  ] as const)('refuses a %s line in the extract that is %s', (grain, id, state) => {
    refusal(
      () => clearRestore(ledger(H_ENTRY, entry(`target: ${grain} ${id} ${state}`)), request()),
      new RegExp(
        `^ledger: entry 2: ${grain === 'athlete' ? 'an' : 'a'} ${grain} line in the extract is ${state}$`,
      ),
    );
  });

  it.each(LEDGER_STATES)(
    'refuses a household line naming another extract id, in state %s',
    (state) => {
      // Correctness and privacy round 1, P1: `target: household <athlete id> reversed` once cleared
      // that athlete. The extract holds one household id, so such a line has the wrong grain.
      for (const id of [ATHLETE, PROGRAM, WORKOUT]) {
        refusal(
          () => clearRestore(ledger(H_ENTRY, entry(`target: household ${id} ${state}`)), request()),
          /^ledger: entry 2: a household line names an id in the extract that is not the household's$/,
        );
      }
    },
  );

  it('ignores a target line outside the extract, in any state', () => {
    const householdOnly: readonly string[] = HOUSEHOLD_ONLY_STATES;
    const lines = LEDGER_STATES.map((s) =>
      entry(`target: ${householdOnly.includes(s) ? 'household' : 'athlete'} ${OUTSIDE} ${s}`),
    );
    expect(clearRestore(ledger(H_ENTRY, ...lines), request()).entry).toBe(1);
  });

  it('pins the grains a restore compares, and the one it only records', () => {
    // A contract pin (AGENTS.md), MEMBER-1 D6: `member` in the first list would make the copy look
    // for membership ids no extract holds.
    expect(LEDGER_GRAINS).toEqual(['household', 'athlete', 'program', 'workout', 'item']);
    expect(RECORDED_ONLY_GRAINS).toEqual(['member']);
  });

  it.each(['pending', 'removed'] as const)(
    "is not stopped by a member line that is %s, the restored household's own adult included",
    (state) => {
      const line = `- Household: ${H}`;
      const text = ledger(
        H_ENTRY,
        entry(`target: member ${MEMBER} ${state}`, line, '- Requester: self'),
      );
      const clearance = clearRestore(text, request());
      expect(clearance.entry).toBe(1);
      expect(Object.keys(clearance.extract)).toEqual([...LEDGER_GRAINS]);
      // The entry's household field is a mention of the household, reported like any other.
      expect(clearance.mentions).toEqual([{ entry: 2, line: lineOf(text, line) }]);
    },
  );

  it('refuses a member line naming an id the restore brings back: the grain is wrong', () => {
    // Ignoring it would let a mistyped grain hide an athlete's deletion.
    for (const id of [ATHLETE, PROGRAM, WORKOUT]) {
      refusal(
        () => clearRestore(ledger(H_ENTRY, entry(`target: member ${id} removed`)), request()),
        /^ledger: entry 2: a member line names an id in the extract, which holds no membership$/,
      );
    }
    refusal(
      () => clearRestore(ledger(H_ENTRY, entry(`target: member ${H} removed`)), request()),
      /^ledger: entry 2 names the household at member grain$/,
    );
  });

  it("refuses a source that is on another household's entry", () => {
    const text = ledger(
      H_ENTRY,
      entry(`target: household ${OTHER_HOUSEHOLD} removed`, `source: ${OLDER_SOURCE}`),
    );
    refusal(
      () => clearRestore(text, request({ source: OLDER_SOURCE })),
      /^ledger: the source is not on the household's entry \(entry 1\)$/,
    );
  });

  it("refuses a source from the household's own earlier, settled entry (an older sibling branch)", () => {
    // Correctness round 1, P2: only the reversing entry's sources count.
    const text = ledger(
      entry(`target: household ${H} reversed`, `source: ${OLDER_SOURCE}`),
      H_ENTRY,
    );
    refusal(
      () => clearRestore(text, request({ source: OLDER_SOURCE })),
      /^ledger: the source is not on the household's entry \(entry 2\)$/,
    );
  });

  it.each([
    ['a connection string', `postgres://u:p@${SOURCE}.neon.tech/db`],
    ['a pooled endpoint', `${SOURCE}-pooler`],
    ['upper case', SOURCE.toUpperCase()],
  ])('refuses a source that is %s, not an endpoint label', (_, source) => {
    refusal(
      () => clearRestore(ledger(H_ENTRY), request({ source })),
      /^ledger: the source is not an endpoint label$/,
    );
  });

  it('refuses an id given to the check that is not a UUID', () => {
    const text = ledger(H_ENTRY);
    refusal(
      () => clearRestore(text, request({ household: PROSE })),
      /^ledger: an id given to the check is not a UUID$/,
    );
    refusal(
      () => clearRestore(text, request({ extract: extract({ athlete: [`${ATHLETE}x`] }) })),
      /^ledger: an id given to the check is not a UUID$/,
    );
    // No dashes is not the repo's uuid shape, so the check refuses it rather than guess.
    refusal(
      () => clearRestore(text, request({ household: H.replaceAll('-', '') })),
      /^ledger: an id given to the check is not a UUID$/,
    );
  });

  it('requires every grain in the request (a missing one does not compile)', () => {
    expectTypeOf<RestoreExtractIds>().toHaveProperty('workout');
    expectTypeOf<RestoreExtractIds>().toHaveProperty('item');
    // A request that forgets workouts and items does not satisfy the type.
    expectTypeOf<{
      household: string[];
      athlete: string[];
      program: string[];
    }>().not.toExtend<RestoreExtractIds>();
    expectTypeOf<{ [G in keyof RestoreExtractIds]: string[] }>().toExtend<RestoreExtractIds>();
  });
});
