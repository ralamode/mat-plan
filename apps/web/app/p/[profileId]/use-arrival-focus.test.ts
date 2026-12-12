// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { INITIAL_ACTION_STATE, type ActionState } from './action-state';
import { useArrivalFocus } from './use-arrival-focus';

/**
 * `useArrivalFocus` (`td-unhydrated-refusal.md` D4 and D5): the decision a form makes about an
 * answer it ARRIVED with. The forms' own tests prove it end to end over server HTML; this pins the
 * hook's contract on its own, so a change to it fails here first, with a name.
 */
const LINE = 'Not saved.';
const refusal: ActionState = { ok: false, error: null, fieldErrors: { name: ['Enter a name.'] } };

const target = () => {
  const el = document.createElement('div');
  el.tabIndex = -1;
  document.body.appendChild(el);
  return el;
};

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

describe('useArrivalFocus', () => {
  it('a client mount (the initial state, by identity) did not arrive: settle does nothing', () => {
    const { result } = renderHook(() => useArrivalFocus(INITIAL_ACTION_STATE, LINE));
    expect(result.current.arrived).toBe(false);
    expect(result.current.autoFocus).toBe(false);
    expect(result.current.firstState).toBe(INITIAL_ACTION_STATE);

    const el = target();
    act(() => result.current.settle(el));
    expect(document.activeElement).toBe(document.body);
    expect(result.current.line).toBe('');
  });

  it('…and an EQUAL but distinct object is an arrival: identity is the signal', () => {
    const { result } = renderHook(() => useArrivalFocus({ ...INITIAL_ACTION_STATE }, LINE));
    expect(result.current.arrived).toBe(true);
  });

  it('an arrived answer asks for autoFocus until a later answer replaces it', () => {
    const { result, rerender } = renderHook(({ state }) => useArrivalFocus(state, LINE), {
      initialProps: { state: refusal },
    });
    expect(result.current.arrived).toBe(true);
    expect(result.current.autoFocus).toBe(true);
    expect(result.current.firstState).toBe(refusal);

    rerender({ state: { ...refusal } });
    expect(result.current.autoFocus).toBe(false);
    // Still arrived: that is about how the page came, not which answer is current.
    expect(result.current.arrived).toBe(true);
    expect(result.current.firstState).toBe(refusal);
  });

  it('settle(null) — an answer with nothing to point at — does nothing', () => {
    const { result } = renderHook(() => useArrivalFocus(refusal, LINE));
    act(() => result.current.settle(null));
    expect(document.activeElement).toBe(document.body);
    expect(result.current.line).toBe('');
  });

  it('nothing focused: settle focuses the target and says nothing', () => {
    const { result } = renderHook(() => useArrivalFocus(refusal, LINE));
    const el = target();
    act(() => result.current.settle(el));
    expect(document.activeElement).toBe(el);
    expect(result.current.line).toBe('');
  });

  it('focus already elsewhere: settle leaves it there and returns the line, until a new answer', () => {
    const { result, rerender } = renderHook(({ state }) => useArrivalFocus(state, LINE), {
      initialProps: { state: refusal },
    });
    const field = document.createElement('input');
    document.body.appendChild(field);
    field.focus();
    const el = target();
    act(() => result.current.settle(el));
    expect(document.activeElement).toBe(field);
    expect(result.current.line).toBe(LINE);

    rerender({ state: { ...refusal } });
    expect(result.current.line).toBe('');
  });

  it('decides ONCE: a second settle after a focus that worked does not announce', () => {
    // Dev StrictMode re-runs the effect, and by then the first run's focus() has moved
    // `activeElement` off <body>. Re-reading it would announce after a focus that worked.
    const { result } = renderHook(() => useArrivalFocus(refusal, LINE));
    const el = target();
    act(() => result.current.settle(el));
    expect(document.activeElement).toBe(el);
    act(() => result.current.settle(el));
    expect(document.activeElement).toBe(el);
    expect(result.current.line).toBe('');
  });
});
