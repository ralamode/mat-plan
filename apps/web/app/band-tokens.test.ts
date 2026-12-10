import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { PAGE_COLUMN_BOX_CLASS, PAGE_GUTTER_CLASS, WORKOUT_BAND_CLASS } from '../lib/constants';

import { AA_NORMAL, luminance, over, parseOklch, ratioOf } from './design/tokens/contrast';
import { blockOf } from './design/tokens/css-block';

/**
 * The `band` token: a workout's surface on the day page (tech debt,
 * `docs/plans/td-day-section-bands.md`), measured from `globals.css` itself in both themes, so a
 * later edit to a value fails here rather than in a screenshot. docs/design.md → Tokens has the rule.
 * The muted-text and focus-ring grounds are pinned with the others, in `token-sets.test.ts` and
 * `focus-ring.test.ts`.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const globals = readFileSync(join(HERE, 'globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function tokensOf(selector: string): Record<string, string> {
  const block = blockOf(globals, selector);
  if (!block) throw new Error(`no ${selector} block in globals.css`);
  return block;
}

it('the band is a Tailwind utility: mapped in @theme inline, so bg-band exists', () => {
  expect(tokensOf('@theme inline')['color-band']).toBe('var(--band)');
});

describe.each([
  ['light', ':root', 1.107],
  ['dark', '.dark', 1.143],
] as const)('the band, %s', (theme, selector, step) => {
  const t = tokensOf(selector);
  // Composited over the theme's own background, as every token test here measures.
  const ratio = (fg: string, bg: string): number => ratioOf(t[fg]!, t[bg]!, t['background']!)!;

  it('is declared, opaque (a translucent band would read differently over the page)', () => {
    expect(t, `${selector} is missing --band`).toHaveProperty('band');
    expect(parseOklch(t['band']!)?.alpha).toBe(1);
  });

  // AA for normal text: the label and the name, then the count, the program, the description,
  // "Superset A" and the rest line. `foreground` at 4.5 also covers the folded line's focus outline
  // (3:1), and `ring` on the band is in `focus-ring.test.ts`'s grounds.
  it.each(['foreground', 'muted-foreground'] as const)('%s on the band is AA', (fg) => {
    expect(ratio(fg, 'band')).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it('"N not saved" is AA on its chip, which is the page colour', () => {
    expect(ratio('destructive', 'background')).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it(`is a step ${theme === 'light' ? 'darker' : 'lighter'} than the page, at its pinned size`, () => {
    const lum = (token: string) =>
      luminance(over(parseOklch(t[token]!)!, parseOklch(t['background']!)!.rgb));
    if (theme === 'light') expect(lum('band')).toBeLessThan(lum('background'));
    else expect(lum('band')).toBeGreaterThan(lum('background'));
    // Three decimals: dark `card` would be 1.105, so a drift onto it fails.
    expect(ratio('band', 'background')).toBeCloseTo(step, 3);
  });
});

/**
 * A pair the band must NOT carry, pinned at its measured value so the reason for the chip survives
 * (the `done-tokens.test.ts` pattern). If a palette change makes it pass, the chip can go.
 */
it('destructive on the bare light band is 4.31:1, under AA: why "N not saved" sits on a chip', () => {
  const t = tokensOf(':root');
  const r = ratioOf(t['destructive']!, t['band']!, t['background']!)!;
  expect(r).toBeCloseTo(4.305, 2);
  expect(r).toBeLessThan(AA_NORMAL);
});

describe('WORKOUT_BAND_CLASS', () => {
  const px = (cls: string, pattern: RegExp) => {
    const match = cls.split(/\s+/).find((c) => pattern.test(c));
    // Never compare two misses: a class written another way must fail here, not pass as equal.
    expect(match, `${pattern} in "${cls}"`).toBeDefined();
    return match!.match(pattern)![1];
  };

  it('bleeds through exactly the page gutter below sm, and stops at sm', () => {
    const gutter = px(PAGE_GUTTER_CLASS, /^px-(\d+)$/);
    expect(px(WORKOUT_BAND_CLASS, /^-mx-(\d+)$/)).toBe(gutter);
    expect(px(WORKOUT_BAND_CLASS, /^px-(\d+)$/)).toBe(gutter);
    expect(WORKOUT_BAND_CLASS.split(/\s+/)).toContain('sm:mx-0');
  });

  it('narrows with the gutter at or below 20rem, by the same query (R10)', () => {
    const SMALL = /^\[@media\(max-width:20rem\)\]:/;
    const small = (cls: string, pattern: RegExp) =>
      px(cls, new RegExp(SMALL.source + pattern.source.slice(1)));
    const gutter = small(PAGE_GUTTER_CLASS, /^px-(\d+)$/);
    expect(gutter, 'the prototype’s 0.5rem').toBe('2');
    expect(small(WORKOUT_BAND_CLASS, /^-mx-(\d+)$/)).toBe(gutter);
    expect(small(WORKOUT_BAND_CLASS, /^px-(\d+)$/)).toBe(gutter);
    // The page's column takes the gutter whole, so the two can never drift apart.
    expect(PAGE_COLUMN_BOX_CLASS.split(/\s+/)).toEqual(
      expect.arrayContaining(PAGE_GUTTER_CLASS.split(/\s+/)),
    );
  });

  it.each(['bg-band', 'border-y', 'sm:border', 'sm:rounded-2xl', 'forced-colors:border-y-2'])(
    'has %s',
    (cls) => {
      expect(WORKOUT_BAND_CLASS.split(/\s+/)).toContain(cls);
    },
  );

  it('names no hard-coded colour, only theme tokens', () => {
    expect(WORKOUT_BAND_CLASS).not.toMatch(
      /(?:bg|border)-(?:\[|(?:gray|neutral|zinc|slate|stone|white|black)\b)/,
    );
  });
});
