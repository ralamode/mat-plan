import { describe, expect, it } from 'vitest';

import { formatNumeric } from './quantity-spelling';

/** Every text of 1 to `max` characters over `alphabet`. */
function* texts(alphabet: readonly string[], max: number, start = ''): Generator<string> {
  if (start.length === max) return;
  for (const character of alphabet) {
    yield start + character;
    yield* texts(alphabet, max, start + character);
  }
}

describe('formatNumeric: the end of a number', () => {
  // The rule as one pattern, which is how it was written until CodeQL flagged its running time. Its
  // answers are bytes in every exported month, so the walk that replaced it must give the same ones.
  const byPattern = (raw: string) => (raw.includes('.') ? raw.replace(/\.?0+$/, '') || '0' : raw);

  it('answers what the pattern answers, for every text of up to 7 of these characters', () => {
    let checked = 0;
    const different: string[] = [];
    for (const raw of texts(['0', '5', '.', '-'], 7)) {
      if (formatNumeric(raw) !== byPattern(raw)) different.push(raw);
      checked += 1;
    }
    expect(different).toEqual([]);
    expect(checked).toBe(21844);
  });

  it('takes time in the length of the text, not in its square', () => {
    // The pattern needs seconds for this one; the walk, well under a millisecond.
    const long = `0.${'0'.repeat(50_000)}5`;
    const before = performance.now();
    expect(formatNumeric(long)).toBe(long);
    expect(formatNumeric(`0.5${'0'.repeat(50_000)}`)).toBe('0.5');
    expect(performance.now() - before).toBeLessThan(1000);
  });
});
