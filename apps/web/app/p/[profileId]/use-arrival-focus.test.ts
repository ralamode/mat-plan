// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { INITIAL_ACTION_STATE, type ActionState } from './action-state';
import { useArrivalFocus, useWarningEditedAway } from './use-arrival-focus';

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
    const { result } = renderHook(() => useArrivalFocus(INITIAL_ACTION_STATE, LINE, true));
    expect(result.current.arrived).toBe(false);
    expect(result.current.autoFocus).toBe(false);
    expect(result.current.firstState).toBe(INITIAL_ACTION_STATE);

    const el = target();
    act(() => result.current.settle(el));
    expect(document.activeElement).toBe(document.body);
    expect(result.current.line).toBe('');
  });

  it('…and an EQUAL but distinct object is an arrival: identity is the signal', () => {
    const { result } = renderHook(() => useArrivalFocus({ ...INITIAL_ACTION_STATE }, LINE, true));
    expect(result.current.arrived).toBe(true);
  });

  it('an arrived answer asks for autoFocus until a later answer replaces it', () => {
    const { result, rerender } = renderHook(({ state }) => useArrivalFocus(state, LINE, true), {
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
    const { result } = renderHook(() => useArrivalFocus(refusal, LINE, true));
    act(() => result.current.settle(null));
    expect(document.activeElement).toBe(document.body);
    expect(result.current.line).toBe('');
  });

  it('nothing focused: settle focuses the target and says nothing', () => {
    const { result } = renderHook(() => useArrivalFocus(refusal, LINE, true));
    const el = target();
    act(() => result.current.settle(el));
    expect(document.activeElement).toBe(el);
    expect(result.current.line).toBe('');
  });

  it('focus already elsewhere: settle leaves it there and returns the line, until a new answer', () => {
    const { result, rerender } = renderHook(({ state }) => useArrivalFocus(state, LINE, true), {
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
    const { result } = renderHook(() => useArrivalFocus(refusal, LINE, true));
    const el = target();
    act(() => result.current.settle(el));
    expect(document.activeElement).toBe(el);
    act(() => result.current.settle(el));
    expect(document.activeElement).toBe(el);
    expect(result.current.line).toBe('');
  });

  it('the line goes when no reason it points at is on screen, and does not come back', () => {
    // On rename the line is visible: "Check the message on this form" with no message is false. And
    // a name typed back and forth across a duplicate match would re-announce it on every crossing.
    const { result, rerender } = renderHook(({ shown }) => useArrivalFocus(refusal, LINE, shown), {
      initialProps: { shown: true },
    });
    const field = document.createElement('input');
    document.body.appendChild(field);
    field.focus();
    act(() => result.current.settle(target()));
    expect(result.current.line).toBe(LINE);

    rerender({ shown: false });
    expect(result.current.line).toBe('');
    rerender({ shown: true });
    expect(result.current.line).toBe('');
  });

  it('a reason gone in the same flush as the settle: the line never shows', () => {
    // The add form: a kind chosen before load clears the kind error at the D7 sync, in the same
    // effect flush that settles.
    const { result, rerender } = renderHook(({ shown }) => useArrivalFocus(refusal, LINE, shown), {
      initialProps: { shown: true },
    });
    const field = document.createElement('input');
    document.body.appendChild(field);
    field.focus();
    act(() => {
      result.current.settle(target());
      rerender({ shown: false });
    });
    expect(result.current.line).toBe('');
  });
});

/**
 * `useWarningEditedAway`: the two parts of its focus move the forms' tests cannot see. The forms
 * prove the move itself; here the warning is a plain element and `shown` is the caller's word.
 */
describe('useWarningEditedAway', () => {
  const FOLDED = 'bea';

  /** The field, edited past the warning, with focus on a button inside the warning. */
  const editedPastTheWarning = () => {
    const field = document.createElement('input');
    field.value = 'Bea B';
    const warning = target();
    const button = document.createElement('button');
    warning.appendChild(button);
    document.body.appendChild(field);
    button.focus();
    /** What had focus when each commit's layout effects had run: before the browser could paint. */
    const atLayout: (Element | null)[] = [];
    const view = renderHook(
      ({ shown }) => {
        const editedAway = useWarningEditedAway({ current: field }, { current: warning }, shown);
        // Declared after the hook, so it runs after the hook's own layout effect and before any
        // passive one.
        useLayoutEffect(() => {
          atLayout.push(document.activeElement);
        }, [shown]);
        return editedAway;
      },
      { initialProps: { shown: true } },
    );
    return { field, warning, atLayout, ...view };
  };

  it('moves focus in the commit that takes the warning away, before the browser can paint', () => {
    const { field, warning, atLayout, result, rerender } = editedPastTheWarning();
    expect(result.current(FOLDED)).toBe(true);
    warning.remove();
    expect(document.activeElement).toBe(document.body);
    rerender({ shown: false });
    // A passive effect gets there too, one painted frame later: the last entry would be <body>.
    expect(atLayout.at(-1)).toBe(field);
  });

  it('moves focus once: a warning that comes back and goes again leaves focus alone', () => {
    const { field, result, rerender } = editedPastTheWarning();
    expect(result.current(FOLDED)).toBe(true);
    rerender({ shown: false });
    expect(document.activeElement).toBe(field);

    const elsewhere = target();
    elsewhere.focus();
    rerender({ shown: true });
    rerender({ shown: false });
    expect(document.activeElement).toBe(elsewhere);
  });
});
