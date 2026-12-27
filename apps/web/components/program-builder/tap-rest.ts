/** How far, in px, a tapped point stays from a control it must not meet: a finger's slip. */
export const TAP_SLACK = 24;

export type Span = { top: number; bottom: number };

/** Where a tap was, in the viewport. */
export type TapPoint = { x: number; y: number };

/**
 * The smallest scroll (`window.scrollBy`'s sign: down is positive) that leaves every span at least
 * `TAP_SLACK` from the viewport height `y`, among those the page can reach; `null` when none does.
 */
export function clearingScroll(
  y: number,
  spans: readonly Span[],
  reach: { up: number; down: number },
): number | null {
  // Half a pixel: a scroll lands on a whole device pixel.
  const clears = (by: number) =>
    spans.every(
      ({ top, bottom }) => bottom - by <= y - TAP_SLACK + 0.5 || top - by >= y + TAP_SLACK - 0.5,
    );
  const found = [
    0,
    ...spans.flatMap(({ top, bottom }) => [bottom - y + TAP_SLACK, top - y - TAP_SLACK]),
  ]
    .filter((by) => by >= -reach.up && by <= reach.down && clears(by))
    .sort((a, b) => Math.abs(a) - Math.abs(b));
  return found[0] ?? null;
}

/**
 * The smallest scroll that puts `words` under the viewport height `y`, a slip from their ends, while
 * `field` stays wholly inside `view`; `null` when the page can't do both.
 */
export function restingScroll(
  y: number,
  words: Span,
  field: Span,
  view: Span,
  reach: { up: number; down: number },
): number | null {
  const slack = Math.min(TAP_SLACK, (words.bottom - words.top) / 2);
  const least = Math.max(words.top + slack - y, field.bottom - view.bottom, -reach.up);
  const most = Math.min(words.bottom - slack - y, field.top - view.top, reach.down);
  return least > most ? null : Math.min(Math.max(0, least), most);
}
