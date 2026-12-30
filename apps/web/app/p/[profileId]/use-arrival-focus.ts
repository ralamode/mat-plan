'use client';

import { athleteNameSchema, foldName } from '@mat-plan/shared';
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import { INITIAL_ACTION_STATE, type ActionState } from './action-state';

/** Nothing on the page has focus: a pending submit was disabled, or a tap focused nothing (iOS). */
function focusIsLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body;
}

/**
 * Whether `text` still leaves the answer's name refusal standing. It is answered once the text is a
 * name the schema accepts AND differs from the refused one: "differs" alone would clear "Enter a
 * name." when the spaces are deleted, over an empty field, and the schema alone would hide a refusal
 * from a server whose rule is newer than this tab's.
 *
 * Used by the message (`useNameErrors`) and by both forms' `[state]` effects, so focus never goes to
 * a name whose error is no longer shown.
 */
export function nameStillRefused(state: ActionState, text: string): boolean {
  if ((state.fieldErrors?.name?.length ?? 0) === 0) return false;
  // No echo to compare with: keep showing it, as nothing says the text has changed.
  if (!state.typed) return true;
  return text === state.typed.name || !athleteNameSchema.safeParse(text).success;
}

/**
 * The name error to show, or `null`. It goes when the name is corrected and stays gone until the next
 * answer: following the text would insert the `role="alert"` again, and read it out again, each time
 * someone cleared the field to retype. Submitting a bad name again gets a fresh answer, and shows it.
 */
export function useNameErrors(state: ActionState, name: string): string[] | null {
  const [correctedFor, setCorrectedFor] = useState<ActionState | null>(null);
  const errors = state.fieldErrors?.name;
  if (!errors?.length || correctedFor === state) return null;
  if (nameStillRefused(state, name)) return errors;
  // Adjusting state during render (React's documented pattern): this answer's error is done.
  setCorrectedFor(state);
  return null;
}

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
 * - **The live region:** `line`, which is `''` again once a later answer replaces the first, or
 *   once no reason it points at is on screen (`reasonShown`), and then stays `''`. "Check the message
 *   on this form" with no message on the form is false, and the line is visible. Latched,
 *   not following the reason: a name typed back and forth across a duplicate match would otherwise
 *   re-announce it on every crossing, which a hydrated form never does.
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
  /** True while a reason the line points at is on screen (a callout, a field error, the alert). */
  reasonShown: boolean,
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
  const [dismissed, setDismissed] = useState(false);
  if (onFirst && announce && !reasonShown && !dismissed) {
    // Adjusting state during render (React's documented pattern): the line goes with its reason.
    setDismissed(true);
  }

  const settle = useCallback(
    (target: HTMLElement | null) => {
      // No answer to show (a client mount), or an answer with nothing to point at (a success).
      if (!arrived || !target) return;
      if (decision.current === null) {
        decision.current = focusIsLost() ? 'focus' : 'announce';
      }
      if (decision.current === 'focus') target.focus();
      else setAnnounce(true);
    },
    [arrived],
  );

  return {
    firstState,
    arrived,
    autoFocus: onFirst,
    line: onFirst && announce && !dismissed ? line : '',
    settle,
  };
}

/**
 * A refusal that arrived with nothing left to show: the parent corrected every field it names (or
 * edited the name past the duplicate) while it was on its way. The caller then says it was not saved.
 * The forms lock their fields while it is, so only a keyboard's late composition can still do that.
 *
 * Decided once per answer, during render, so the line lands in the same commit as the answer. Never
 * for the answer the page arrived with, which was on screen before it loaded. An error the parent
 * saw and then corrected is not this case.
 *
 * ⚠️ **Dropped for good once a reason shows** (the name typed back to the duplicate): the line names
 * the submit button, which a warning hides. Off while `pending`, so a second one in a row is a
 * change to the live region and is read again.
 */
export function useNothingShown(
  state: ActionState,
  pending: boolean,
  /** True while anything on the form says why it was not saved. */
  reasonShown: boolean,
): boolean {
  const [answered, setAnswered] = useState(state);
  const [nothingShown, setNothingShown] = useState(false);
  if (state !== answered) {
    setAnswered(state);
    // The render this queues drops it if a reason shows. Not decided here: rename's `stale` latch
    // still holds the previous answer's value in this one.
    setNothingShown(!state.ok);
  } else if (nothingShown && reasonShown) {
    setNothingShown(false);
  }
  return nothingShown && !pending;
}

/**
 * A duplicate warning the parent edited away BEFORE hydration: they changed the name so it no longer
 * folds to the match, so the D7 sync is about to unmount the warning. Call the returned check from
 * the `[state]` effect's first run with the warning's `folded`; it answers `true` when the warning is
 * gone at load, and then the caller does NOT `settle` (focusing a warning that is about to go would
 * scroll to it and read it out, then lose focus to `<body>`).
 *
 * If focus is on a control INSIDE the warning (Save anyway, Add another, Restore, Open), it would
 * fall to `<body>` with the unmount, so the name field takes it, in the same commit as the unmount
 * (a layout effect): focused any earlier, the field would still be described by the warning. Not
 * when the warning's own box has focus: it is `tabIndex={-1}`, so only a tap put it there, often to
 * put a phone's keyboard away, and focusing the field would bring the keyboard back.
 */
export function useWarningEditedAway(
  nameRef: RefObject<HTMLInputElement | null>,
  warningRef: RefObject<HTMLElement | null>,
  /** Whether the warning renders now. */
  shown: boolean,
): (folded: string) => boolean {
  const refocus = useRef(false);
  useLayoutEffect(() => {
    if (!refocus.current || shown) return;
    refocus.current = false;
    nameRef.current?.focus();
  }, [shown, nameRef]);
  return useCallback(
    (folded: string) => {
      const field = nameRef.current;
      if (!field || foldName(field.value) === folded) return false;
      const warning = warningRef.current;
      const active = document.activeElement;
      if (warning && active !== warning && warning.contains(active)) refocus.current = true;
      return true;
    },
    [nameRef, warningRef],
  );
}
