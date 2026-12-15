import { act } from '@testing-library/react';
import type { ReactElement } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { expect, vi } from 'vitest';

/**
 * **A form that ARRIVES with an answer, at the component tier** (`td-unhydrated-refusal.md`, Proofs).
 *
 * Without JavaScript a refusal is the page re-rendered, and `useActionState`'s FIRST state is the
 * action's result, on the server and again at hydration. A test that reaches a refusal by
 * submitting never sees that: its first state is always `INITIAL_ACTION_STATE`. So the file mocks
 * `react` with {@link reactWithFirstAnswers}, which wraps the REAL `useActionState` and, for an
 * action registered in {@link firstAnswers}, hands it that answer as its initial state, by action,
 * because the add form calls it twice (add and restore):
 *
 * ```ts
 * const arrived = await vi.hoisted(() => import('@/test/arrived-answer'));
 * vi.mock('react', (importOriginal) => arrived.reactWithFirstAnswers(importOriginal));
 * afterEach(arrived.reset);
 * ```
 *
 * Then {@link serverRender} is the HTML the browser receives (`renderToString`, so every native
 * attribute is as Next emits it) and {@link hydrate} is `hydrateRoot` over it, collecting every
 * hydration error rather than letting one pass as console noise.
 */

/** action → the answer its `useActionState` starts from. Cleared by {@link reset}. */
export const firstAnswers = new Map<unknown, unknown>();

/** A `vi.mock('react', …)` factory: the real module, with `useActionState` seeded by action. */
export const reactWithFirstAnswers = async (
  importOriginal: () => Promise<typeof import('react')>,
) => {
  const actual = await importOriginal();
  // Untyped at the seam: the hook's overloads are generic over each action's state, and this only
  // swaps the initial state for the registered one, so the cast cannot hide a shape change.
  const real = actual.useActionState as unknown as (a: unknown, s: unknown, p?: string) => unknown;
  const useActionState = ((action: unknown, initial: unknown, permalink?: string) =>
    real(
      action,
      firstAnswers.has(action) ? firstAnswers.get(action) : initial,
      permalink,
    )) as unknown as typeof actual.useActionState;
  return { ...actual, useActionState };
};

const mounted: { root?: Root; container: HTMLElement }[] = [];

/** The server's HTML for `ui`, placed in the document as the browser would parse it. */
export function serverRender(ui: ReactElement): { html: string; container: HTMLElement } {
  const html = renderToString(ui);
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);
  mounted.push({ container });
  return { html, container };
}

/** How many elements in `html` carry the native `autofocus` attribute. */
export const autofocusCount = (html: string) => (html.match(/autofocus=""/g) ?? []).length;

/**
 * `hydrateRoot(container, ui)`, with every `console.error` and recoverable error collected into
 * `errors` (a mismatch is reported through one or the other).
 */
export async function hydrate(container: HTMLElement, ui: ReactElement): Promise<string[]> {
  const errors: string[] = [];
  const spy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    errors.push(args.map(String).join(' '));
  });
  try {
    const root = await act(async () =>
      hydrateRoot(container, ui, { onRecoverableError: (e) => errors.push(String(e)) }),
    );
    const entry = mounted.find((m) => m.container === container);
    if (entry) entry.root = root;
  } finally {
    spy.mockRestore();
  }
  return errors;
}

/**
 * ⚠️ **jsdom's one false mismatch, asserted exactly rather than tolerated.** jsdom defines
 * `autofocus` only on `input`/`select`/`button`, so hydrating a `div` or `p` that carries it reports
 * the attribute as missing on the client: in THIS environment only, since real browsers have
 * `HTMLElement.autofocus` (`td-unhydrated-refusal.md`, Proofs). The fix is not to drop `autoFocus`
 * on the client render, which would be a real mismatch. One error, and that diff, or the test fails.
 */
export function expectOnlyJsdomAutofocusMismatch(errors: string[]) {
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("didn't match the client properties");
  // …and the diff names that attribute and no other: React marks a client prop `+` and the server
  // HTML's `-` at the start of a line, then the indented `prop=value`.
  const diff = errors[0]!
    .split('\n')
    .filter((line) => /^[+-]\s+\w+=/.test(line))
    .map((line) => line.replace(/\s+/g, ' ').trim());
  expect(diff).toEqual(['+ autoFocus={true}', '- autoFocus={undefined}']);
}

/** `afterEach`: forget every seeded answer, unmount every hydrated root, drop every container. */
export function reset() {
  firstAnswers.clear();
  for (const { root, container } of mounted.splice(0)) {
    if (root) act(() => root.unmount());
    container.remove();
  }
  (document.activeElement as HTMLElement | null)?.blur?.();
}
