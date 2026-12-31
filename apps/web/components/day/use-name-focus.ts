'use client';

import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

import { isNowhere } from '@/lib/a11y/focus-handoff';

import { useDay } from './day-context';
import { DAY_COPY } from './day-copy';
import { spokenValues } from './row-values';
import type { RowChange } from './use-change';
import type { useRow } from './use-row';

/**
 * Focus handed to the exercise's name when a refresh takes away the control that held it (day-page.md
 * invariant 24): the nearest named thing still there. Never a ✓ (Enter would un-tick another
 * person's set), another field (typing would edit their number) or "+ Add set" (Enter adds one).
 */
type NameRef = RefObject<HTMLHeadingElement | null>;

/** Focuses the name, without scrolling, if it is still there and focus is nowhere. Whether it did. */
export function focusName(nameRef: NameRef): boolean {
  if (!nameRef.current || !isNowhere(document.activeElement, null)) return false;
  nameRef.current.focus({ preventScroll: true });
  return true;
}

/**
 * Calls `onGone` when the component holding `ref`'s element unmounts while focus is on it or in it. So a
 * control that goes while its row stays needs a component of its own.
 * A layout effect's cleanup runs before the element leaves the document, so focus is still on it;
 * what replaces it is not on screen yet, so `onGone` waits for the commit (a microtask).
 */
export function useGoneWithFocus(ref: RefObject<HTMLElement | null>, onGone: () => void) {
  const latest = useRef(onGone);
  useLayoutEffect(() => {
    latest.current = onGone;
  });
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (el?.contains(document.activeElement)) latest.current();
    };
  }, [ref]);
}

/**
 * Which of a row's controls went: the field a new ✓ reads (`new`), a logged number's Change field
 * (`change`), a button on its status line (`status`: Undo, the ✕, Try again, Reload), or its ✓ (`tick`).
 */
export type GoneControl = 'new' | 'change' | 'status' | 'tick';

/**
 * For a row's controls: what to call when one goes with focus while its row stays, because another
 * phone changed the set or the day can no longer be written. Focus goes to the name, and the row says
 * what is stored now, unless something else says it. Never said: on a read-only day, while a write of
 * this row is in flight, or for its ✓ (it goes only once the row cannot be written).
 * - **A field**: `savedAs` also holds when it was this phone's own ✓ whose answer was lost. Silent for
 *   a set still logged whose Change field went (`useChange` says a change to the stored numbers; an
 *   exercise that only changed unit is said by neither).
 * - **A status button**: silent when `useChange` has just spoken (`elsewhere`), when this phone's own
 *   save or refusal did (a write was in flight, or its line or message shows), and for a set that already showed un-ticked. A
 *   number still typed over is said to be unsaved.
 *
 * A row that went too is `rowGone`'s (`here`: React runs that cleanup first today, so this only stops
 * relying on the order).
 */
export function useControlGone(
  r: ReturnType<typeof useRow>,
  change: RowChange,
  name: string,
  nameRef: NameRef,
) {
  const day = useDay();
  const latest = useRef({ r, change, name, day });
  // The row as it was when the ✕ was pressed: while its line is held, a button on it goes only at the
  // end of the press, after the change that took it away.
  const atPress = useRef<typeof latest.current | null>(null);
  const here = useRef(false);
  useLayoutEffect(() => {
    latest.current = { r, change, name, day };
    atPress.current = change.holding ? (atPress.current ?? latest.current) : null;
  });
  useLayoutEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return useCallback(
    (control: GoneControl) => {
      // Called from a layout cleanup, so this is still the row as it was with the control on screen.
      const before = (control === 'status' && atPress.current) || latest.current;
      queueMicrotask(() => {
        if (!here.current || !focusName(nameRef)) return;
        const now = latest.current;
        if (control === 'tick' || now.day.readOnly || now.r.pending) return;
        const { logged } = now.r;
        const { announce } = DAY_COPY;
        const say = (text: string) => now.day.announce(text, 'elsewhere');
        if (control === 'new') {
          if (logged) say(announce.savedAs(now.name, spokenValues(logged)));
        } else if (control === 'change') {
          if (!logged) say(announce.unticked(now.name));
        } else if (before.r.pending || now.r.error || now.change.line) {
          return;
        } else if (!logged) {
          if (before.r.logged) say(announce.unticked(now.name));
        } else if (now.change.elsewhere === before.change.elsewhere) {
          say(
            now.change.was
              ? announce.failed(now.name, now.change.was)
              : announce.savedAs(now.name, spokenValues(logged)),
          );
        }
      });
    },
    [nameRef],
  );
}
