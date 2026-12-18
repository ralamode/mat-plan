// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  CHRISTMAS_LIGHTS_CLASS,
  CHRISTMAS_LIGHTS_END,
  CHRISTMAS_LIGHTS_HREF,
  CHRISTMAS_SNOW_CLASS,
  ChristmasLights,
  christmasLightsOn,
} from './christmas-lights';

afterEach(cleanup);

describe('the season ends on its own', () => {
  it('ends at midnight New York time at the end of 2026-12-27', () => {
    // The contract pin: the literal belongs on this side, once.
    expect(new Date(CHRISTMAS_LIGHTS_END).toISOString()).toBe('2026-12-28T05:00:00.000Z');
    expect(
      new Date(CHRISTMAS_LIGHTS_END).toLocaleString('en-US', { timeZone: 'America/New_York' }),
    ).toBe('12/28/2026, 12:00:00 AM');
  });

  it('is on before the end, off at it and after it, and off for a time that is not a number', () => {
    expect(christmasLightsOn(Date.parse('2026-12-18T12:00:00Z'))).toBe(true);
    expect(christmasLightsOn(CHRISTMAS_LIGHTS_END - 1)).toBe(true);
    expect(christmasLightsOn(CHRISTMAS_LIGHTS_END)).toBe(false);
    expect(christmasLightsOn(CHRISTMAS_LIGHTS_END + 1)).toBe(false);
    expect(christmasLightsOn(Date.parse('2027-06-01T00:00:00Z'))).toBe(false);
    expect(christmasLightsOn(Number.NaN)).toBe(false);
    expect(christmasLightsOn(Number.POSITIVE_INFINITY)).toBe(false);
    // The one input the finite guard decides: `-Infinity < END` is true.
    expect(christmasLightsOn(Number.NEGATIVE_INFINITY)).toBe(false);
  });

  it('reads the real clock when the shell passes nothing: on 1 ms before the end, off at it', () => {
    // 🔴 This is what switches the lights off in production. Every other test passes a time in.
    vi.useFakeTimers();
    try {
      vi.setSystemTime(CHRISTMAS_LIGHTS_END - 1);
      expect(christmasLightsOn()).toBe(true);
      expect(render(<ChristmasLights besideRail />).container.innerHTML).not.toBe('');
      cleanup();

      vi.setSystemTime(CHRISTMAS_LIGHTS_END);
      expect(christmasLightsOn()).toBe(false);
      expect(render(<ChristmasLights besideRail />).container.innerHTML).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('<ChristmasLights>', () => {
  it('while on: one hidden, empty strip and the stylesheet link', () => {
    const { container } = render(<ChristmasLights besideRail={false} on />);
    const strip = container.querySelector(`.${CHRISTMAS_LIGHTS_CLASS}`);
    expect(strip).not.toBeNull();
    expect(strip?.getAttribute('aria-hidden')).toBe('true');
    expect(strip?.childNodes).toHaveLength(0);
    expect(strip?.hasAttribute('data-beside-rail')).toBe(false);
    const snow = container.querySelector(`.${CHRISTMAS_SNOW_CLASS}`);
    expect(snow?.getAttribute('aria-hidden')).toBe('true');
    expect(snow?.childNodes).toHaveLength(0);
    // React 19 hoists a `precedence` stylesheet into <head>; look anywhere in the document.
    expect(
      document.querySelectorAll(`link[rel="stylesheet"][href="${CHRISTMAS_LIGHTS_HREF}"]`),
    ).toHaveLength(1);
  });

  it('beside the rail: marks the strip so the stylesheet starts it after the rail', () => {
    const { container } = render(<ChristmasLights besideRail on />);
    expect(
      container.querySelector(`.${CHRISTMAS_LIGHTS_CLASS}`)?.hasAttribute('data-beside-rail'),
    ).toBe(true);
  });

  it('once over: renders nothing and links nothing', () => {
    // A hoisted stylesheet outlives the test that rendered it, so count what THIS render adds.
    const links = () => document.querySelectorAll(`link[href="${CHRISTMAS_LIGHTS_HREF}"]`).length;
    const before = links();
    const { container } = render(
      <ChristmasLights besideRail on={christmasLightsOn(CHRISTMAS_LIGHTS_END)} />,
    );
    expect(container.innerHTML).toBe('');
    expect(links()).toBe(before);
  });
});

describe('the stylesheet', () => {
  // `public/` is served at `/`, so the href is the file's path under it.
  const file = readFileSync(join(__dirname, '../../public', CHRISTMAS_LIGHTS_HREF), 'utf8');
  /** The rules without their comments, which are prose and may say "URL" or "animation". */
  const css = file.replace(/\/\*[\s\S]*?\*\//g, '');
  /** Each `@keyframes` block: its name and its body. */
  const keyframes = [...css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)];
  /** Every rule's prelude, `@media` wrappers and `@keyframes` blocks removed first. */
  const selectors = [
    ...css
      .replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '')
      .replace(/@media[^{]*\{/g, '')
      .matchAll(/([^{}]+)\{/g),
  ].map((m) => m[1]!.trim());

  it('styles the two classes the component renders, and nothing outside them', () => {
    expect(selectors.length).toBeGreaterThan(0);
    const own = new RegExp(
      `^(\\.dark )?\\.(${CHRISTMAS_LIGHTS_CLASS}|${CHRISTMAS_SNOW_CLASS})(\\[data-beside-rail\\])?(::before|::after)?$`,
    );
    for (const selector of selectors) {
      for (const part of selector.split(',')) expect(part.trim(), selector).toMatch(own);
    }
  });

  it('is decorative only: no imports, no URLs, no transitions, never takes the pointer', () => {
    expect(css).not.toMatch(/@import|url\(|@font-face|transition/i);
    expect(css).toMatch(/pointer-events:\s*none/);
  });

  it('moves only the snow, and only by transform', () => {
    expect(keyframes.length).toBeGreaterThan(0);
    for (const [, name, body] of keyframes) {
      expect(name).toMatch(new RegExp(`^${CHRISTMAS_SNOW_CLASS}-`));
      for (const [, prop] of body!.matchAll(/([\w-]+)\s*:/g)) expect(prop, name).toBe('transform');
    }
    // Every `animation` declaration sits in a snow rule.
    const animated = [...css.matchAll(/([^{}]+)\{[^{}]*\banimation\s*:/g)].map((m) => m[1]!.trim());
    expect(animated.length).toBeGreaterThan(0);
    for (const rule of animated) expect(rule).toMatch(new RegExp(`^\\.${CHRISTMAS_SNOW_CLASS}::`));
  });

  it('switches both off under forced colours and the snow under reduced motion', () => {
    expect(css).toMatch(
      /@media \(forced-colors: active\)\s*\{\s*\.xmas-lights,\s*\.xmas-snow\s*\{\s*display: none;/,
    );
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.xmas-snow\s*\{\s*display: none;/,
    );
  });
});
