'use client';

import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

import { isNowhere } from '@/lib/a11y/focus-handoff';

import { useDay } from './day-context';
import { DAY_COPY } from './day-copy';
import { spokenValues } from './row-values';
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
 * Calls `onGone` when the component holding `ref`'s element unmounts while that element has focus.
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
      if (el && document.activeElement === el) latest.current();
    };
  }, [ref]);
}

/** Which of a row's fields went: the one a new ✓ reads, or a logged number's Change field. */
export type GoneField = 'new' | 'change';

/**
 * For a row's number fields: what to call when one goes with focus while its row stays, because
 * another phone logged the set (or un-ticked it, for a Change field). Focus goes to the name, and the
 * row says what is stored now. `savedAs` also holds when it was this phone's own ✓ whose answer was
 * lost. Not said: on a read-only day, while a write of this row is in flight, or for a set still
 * logged whose Change field went (`useChange` says a change to the stored numbers; an exercise that only
 * changed unit is said by neither). A row that went too is `rowGone`'s
 * (`here`: React runs that cleanup first today, so this only stops relying on the order).
 */
export function useFieldGone(r: ReturnType<typeof useRow>, name: string, nameRef: NameRef) {
  const day = useDay();
  const latest = useRef({ r, name, day });
  const here = useRef(false);
  useLayoutEffect(() => {
    latest.current = { r, name, day };
  });
  useLayoutEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return useCallback(
    (field: GoneField) => {
      queueMicrotask(() => {
        if (!here.current || !focusName(nameRef)) return;
        const now = latest.current;
        if (now.day.readOnly || now.r.pending) return;
        const { logged } = now.r;
        if (field === 'new' && logged) {
          now.day.announce(DAY_COPY.announce.savedAs(now.name, spokenValues(logged)), 'elsewhere');
        } else if (field === 'change' && !logged) {
          now.day.announce(DAY_COPY.announce.unticked(now.name), 'elsewhere');
        }
      });
    },
    [nameRef],
  );
}
