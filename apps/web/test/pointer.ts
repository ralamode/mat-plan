import { vi } from 'vitest';

/**
 * Pins the pointer `prefersFineFocus()` (`lib/a11y/pointer.ts`) sees: `coarse` as on a phone or a
 * tablet, `fine` as with a mouse. A suite that depends on where focus opens names its pointer with
 * this rather than inheriting jsdom's: jsdom before 31.1 had no `matchMedia` (read as "not fine"),
 * and 31.1 added one that reports a fine pointer, which moved focus in every such test at once.
 *
 * Undo with `vi.unstubAllGlobals()` in the suite's `afterEach`.
 */
export function stubPointer(pointer: 'coarse' | 'fine'): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === `(pointer: ${pointer})`,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
}
