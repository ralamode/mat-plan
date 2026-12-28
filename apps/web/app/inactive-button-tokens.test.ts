import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { AA_LARGE, AA_NORMAL, contrastRatio, over, parseOklch } from './design/tokens/contrast';
import { blockOf } from './design/tokens/css-block';

/**
 * An inactive (`aria-disabled`) `Button`, measured from `globals.css`: its label and its focus ring
 * stay readable. axe skips `aria-disabled` elements, so nothing else checks this.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const globals = readFileSync(join(HERE, 'globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The opacity the class really asks for, so a change to it is measured, not assumed. */
const inactiveAlpha = (variant: 'default' | 'outline' | 'ghost' | 'destructive') => {
  const found = /(?:^|\s)aria-disabled:opacity-(\d+)(?=\s|$)/.exec(cn(buttonVariants({ variant })));
  if (!found) throw new Error(`${variant} has no inactive opacity`);
  return Number(found[1]) / 100;
};

describe.each([
  ['light', ':root'],
  ['dark', '.dark'],
] as const)('an inactive button, %s', (_theme, selector) => {
  const tokens = blockOf(globals, selector)!;
  const color = (token: string) => parseOklch(tokens[token]!)!;
  const GROUNDS = ['background', 'card', 'band', 'muted', 'done-surface'] as const;

  /** `fg` on `fill` (or straight on the ground), the whole button drawn at `alpha`. */
  const faded = (alpha: number, fg: string, fill: string | null, ground: string) => {
    const base = color(ground).rgb;
    const at = (token: string) => over({ ...color(token), alpha }, base);
    return contrastRatio(at(fg), fill ? at(fill) : base);
  };

  it.each(GROUNDS)('default, outline and ghost labels clear 4.5:1 on %s', (ground) => {
    const label = {
      default: faded(inactiveAlpha('default'), 'primary-foreground', 'primary', ground),
      outline: faded(inactiveAlpha('outline'), 'foreground', 'background', ground),
      ghost: faded(inactiveAlpha('ghost'), 'foreground', null, ground),
    };
    for (const ratio of Object.values(label)) expect(ratio).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(GROUNDS)('the focus ring clears 3:1 on %s', (ground) => {
    expect(faded(inactiveAlpha('ghost'), 'foreground', null, ground)).toBeGreaterThanOrEqual(
      AA_LARGE,
    );
  });

  it('destructive is grey at full strength, and that label clears 4.5:1', () => {
    expect(inactiveAlpha('destructive')).toBe(1);
    expect(faded(1, 'muted-foreground', 'muted', 'background')).toBeGreaterThanOrEqual(AA_NORMAL);
    // Why it is not faded like the rest.
    expect(faded(0.6, 'destructive-foreground', 'destructive', 'background')).toBeLessThan(
      AA_NORMAL,
    );
  });
});
