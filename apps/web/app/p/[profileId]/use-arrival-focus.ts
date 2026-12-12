'use client';

import { useCallback, useRef, useState } from 'react';

import { INITIAL_ACTION_STATE, type ActionState } from './action-state';

/**
 * A form that ARRIVED with an answer: shows a refusal that came back before the page hydrated, then
 * hands focus or a spoken line over at hydration (`td-unhydrated-refusal.md`, D4 and D5).
 *
 * ## When a form arrives with an answer
 *
 * A form submitted before hydration is the browser's own POST, and Next answers it with the page
 * re-rendered: `useActionState`'s FIRST state is the action's result, on the server and again at
 * hydration. A client mount always starts from `INITIAL_ACTION_STATE`, so `firstState !==
 * INITIAL_ACTION_STATE` (by identity) is the signal, and `state === firstState` means no later answer
 * has replaced it.
 *
 * ## What the caller does with it
 *
 * - **Render:** `autoFocus` on the refusal's target while `autoFocus` is true. The server emits it as
 *   the native `autofocus` attribute, which is the only thing that can move focus before scripts run;
 *   hydration never calls `focus()` for it.
 * - **The `[state]` effect:** on the first answer, `settle(target)`; on every later one, focus the
 *   target as before. `settle` decides ONCE: if nothing is focused (the attribute did not take),
 *   it focuses the target; otherwise it leaves focus where the parent put it and returns `line` for
 *   the form's polite live region. A load-time focus is not announced by mobile screen readers, and
 *   re-focusing the focused element fires nothing, so the line is the announcement.
 * - **The live region:** `line`, which is `''` again once a later answer replaces the first.
 *
 * ⚠️ **The decision is kept in a ref.** Dev StrictMode re-runs effects, and by then the first run's
 * `focus()` has changed `document.activeElement`: re-reading it would announce after a focus that
 * worked. ⚠️ **"First run" is `state === firstState`, not a mounted ref**, for the same reason.
 *
 * ⚠️ **Polite, not `role="alert"`.** `announcer.tsx` rule 2 sends a refusal the person must act on
 * to an alert, but here the reason is already on screen, and an alert would cut into the page-load
 * reading.
 */
export function useArrivalFocus(
  state: ActionState,
  line: string,
): {
  /** The first state this island mounted with. */
  firstState: ActionState;
  /** True when the page was rendered from an answer (a native POST), not from a client mount. */
  arrived: boolean;
  /** Render `autoFocus` on the refusal's target. */
  autoFocus: boolean;
  /** For the polite live region; `''` unless `settle` chose to announce. */
  line: string;
  /** Call from the `[state]` effect while `state === firstState`; a `null` target is no refusal. */
  settle: (target: HTMLElement | null) => void;
} {
  const [firstState] = useState(state);
  const arrived = firstState !== INITIAL_ACTION_STATE;
  const onFirst = arrived && state === firstState;
  const decision = useRef<'focus' | 'announce' | null>(null);
  const [announce, setAnnounce] = useState(false);

  const settle = useCallback(
    (target: HTMLElement | null) => {
      // No answer to show (a client mount), or an answer with nothing to point at (a success).
      if (!arrived || !target) return;
      if (decision.current === null) {
        const active = document.activeElement;
        decision.current = !active || active === document.body ? 'focus' : 'announce';
      }
      if (decision.current === 'focus') target.focus();
      else setAnnounce(true);
    },
    [arrived],
  );

  return { firstState, arrived, autoFocus: onFirst, line: onFirst && announce ? line : '', settle };
}
