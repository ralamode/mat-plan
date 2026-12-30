/**
 * **A day-page ✓ tapped before the page's scripts arrive is kept** (day-page.md invariant 33). The
 * page is server-rendered, so a ✓ is on screen before React can answer it: about 1.7 s on a slow
 * network with the scripts not cached, as after a release. This script is in the HTML itself, so it
 * hears such a tap, marks the ✓ (dashed, never green: nothing is sent yet), and
 * `components/day/use-early-input.ts` sends it once the row is live.
 *
 * - Only an un-ticked ✓. A second early tap changes nothing: before the ✓ answers, it most likely
 *   means "did that work?", and undoing it would lose the set.
 * - **Typing in the row drops its mark**: the ✓ was for the numbers as they were, and hydration can
 *   land after the "3" of "35". The person taps ✓ again when done.
 * - **The mark goes after {@link EARLY_TAP_KEPT_MS}** if the scripts have not come, so a page that
 *   never finishes loading does not look as if it is sending.
 * - The day screen ends it in its first commit (`endEarlyTaps`): from then on React hears every tap.
 *
 * Plain script text, rendered with the page's CSP nonce by `app/layout.tsx`.
 */
export const EARLY_TAP_ATTRIBUTE = 'data-early-tap';
/** On a ✓ that would log its row: what the script listens for. */
export const LOGS_ON_TAP_ATTRIBUTE = 'data-logs-on-tap';
export const EARLY_TAP_KEPT_MS = 10_000;
const END = '__matPlanEndEarlyTaps';

export const EARLY_TAP_SCRIPT = `(function () {
  function keep(event) {
    var target = event.target;
    var tick = target && target.closest && target.closest('[${LOGS_ON_TAP_ATTRIBUTE}]');
    if (!tick || tick.hasAttribute('${EARLY_TAP_ATTRIBUTE}')) return;
    tick.setAttribute('${EARLY_TAP_ATTRIBUTE}', '');
    clearTimeout(tick.earlyTapTimer);
    tick.earlyTapTimer = setTimeout(function () { tick.removeAttribute('${EARLY_TAP_ATTRIBUTE}'); }, ${EARLY_TAP_KEPT_MS});
  }
  function drop(event) {
    var row = event.target && event.target.closest && event.target.closest('tr, li');
    var tick = row && row.querySelector('[${EARLY_TAP_ATTRIBUTE}]');
    if (tick) tick.removeAttribute('${EARLY_TAP_ATTRIBUTE}');
  }
  document.addEventListener('click', keep, true);
  document.addEventListener('input', drop, true);
  window.${END} = function () {
    document.removeEventListener('click', keep, true);
    document.removeEventListener('input', drop, true);
  };
})();`;

/** Stops listening for early taps. Safe to call again, and where the script never ran. */
export function endEarlyTaps(): void {
  (window as { [END]?: () => void })[END]?.();
}
