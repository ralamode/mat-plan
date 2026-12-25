import { fireEvent } from '@testing-library/react';

/**
 * A click at a given `event.timeStamp` (tests only). The double-tap guards (`DOUBLE_TAP_MS`) compare
 * the taps' own timestamps, so a test that waited in real time between two taps passed or failed
 * by how loaded the machine was: under three suites at once, "straight after" took more than 500ms.
 * Taps at stated times make "the same tap" and "a new tap" exact, and need no sleep.
 *
 * jsdom stamps a real event with `Date.now()`, so the clock starts there: a stated tap after a
 * `fireEvent.click` on the same control never reads as earlier than it.
 */
export function tapAt(element: Element, timeStamp: number) {
  sendAt(element, new MouseEvent('click', { bubbles: true, cancelable: true }), timeStamp);
}

function sendAt(element: Element, event: Event, timeStamp: number) {
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  fireEvent(element, event);
}

/** A clock for a run of taps, each a second apart: no two are the same tap. */
export function tapClock(start = Date.now()) {
  let now = start;
  return {
    /** A tap a full second after the last. */
    tap: (element: Element) => tapAt(element, (now += 1000)),
    /** A second tap 100ms after the last: within `DOUBLE_TAP_MS`, so the same tap. */
    again: (element: Element) => tapAt(element, now + 100),
    /** As `tap`, for a form's submit: jsdom stamps the one a click makes with the real time. */
    submit: (form: Element) =>
      sendAt(form, new Event('submit', { bubbles: true, cancelable: true }), (now += 1000)),
    /** As `again`, for a form's submit. */
    submitAgain: (form: Element) =>
      sendAt(form, new Event('submit', { bubbles: true, cancelable: true }), now + 100),
    /** As `tap`, for Enter in a field. */
    enter: (field: Element) =>
      sendAt(
        field,
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        (now += 1000),
      ),
  };
}
