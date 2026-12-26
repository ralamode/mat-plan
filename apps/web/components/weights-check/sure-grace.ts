'use client';

import { SURE_GRACE_MS } from '@mat-plan/shared/values';
import { useRef, type KeyboardEvent } from 'react';

/** Now, on the clock `event.timeStamp` uses, for a caller with no event at hand (an answer). */
const eventNow = () => new Event('grace').timeStamp;

/**
 * **One grace for every button that answers a question about a weight** (chunk 9 plan P8 and P9):
 * for `SURE_GRACE_MS` after the question shows or one is answered, a tap on any of them is a double
 * tap's second half and does nothing. A screen has one, shared by all its questions: with one per
 * note, a Keep moved the next note under the thumb and the same double tap answered it.
 *
 * Times are the taps' own `event.timeStamp`s, as `isSameTap`'s.
 */
export function useSureGrace() {
  const from = useRef(Number.NEGATIVE_INFINITY);
  return {
    restart: (at: number = eventNow()) => {
      from.current = at;
    },
    within: (at: number = eventNow()) => at - from.current < SURE_GRACE_MS,
  };
}

/** A held Enter repeats its click on whatever takes focus next: held back. Other keys pass. */
export const holdRepeat = (event: KeyboardEvent) => {
  if (event.repeat && event.key === 'Enter') event.preventDefault();
};
