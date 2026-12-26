/** How far, in px, a tapped point stays from a control it must not meet: a finger's slip. */
export const TAP_SLACK = 24;

export type Span = { top: number; bottom: number };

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
