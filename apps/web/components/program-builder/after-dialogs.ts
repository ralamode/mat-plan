/**
 * Holds a page-level line while a dialog is open (BETA1-G1 P2b, the program page's move line).
 *
 * While a `Sheet` is open, Radix `aria-hidden`s every sibling of its portal (`hideOthers`, marked
 * `data-aria-hidden`) and its overlay covers the page: a line said on the page's status bar then is
 * neither heard nor seen. `components/ui/sheet.tsx` → "What consumers owe" asks for page-level lines
 * once focus is back. A line that lands on its own (an answer from the server, a re-read) cannot
 * use the sheet's `onReturned`, so this watches the page instead.
 *
 * **The order a close takes** (`@radix-ui/react-focus-scope@1.3.1`, its unmount cleanup): the
 * dialog's node leaves the DOM at commit; `hideOthers` is undone in an effect cleanup; focus goes
 * back to the trigger, and `onReturned` runs, in a `setTimeout(0)` queued from another cleanup. A
 * frame can land before that timeout. So the hold is released only when no dialog is in the
 * document, nothing is still `data-aria-hidden` and focus has left `<body>` (where it falls when
 * the focused node inside the dialog is removed), or `RETURN_WAIT_MS` after the dialog left.
 * Then `say` runs a frame later, unless a dialog opened again meanwhile, which holds it again.
 *
 * DOM-wide on purpose: it covers every sheet on the page (Put on, Copy, Move a day, and any later
 * one) without an open flag threaded through each, and leaves `sheet.tsx` untouched.
 */

const DIALOG = '[role="dialog"], [role="alertdialog"]';
/** `hideOthers`' marker (the `aria-hidden` package's default `markerName`, which Radix uses). */
const HIDDEN = '[data-aria-hidden]';

/**
 * How long after the dialog leaves the DOM the hold waits for focus to come back. Radix returns it
 * in a `setTimeout(0)`; this is the floor for a page where focus has nowhere to go.
 */
export const RETURN_WAIT_MS = 100;

/** A dialog is in the document (open, or closing). */
export const dialogOpen = () => document.querySelector(DIALOG) !== null;

/**
 * The page is held: a dialog is in the document, or one has just left and the page is still
 * `data-aria-hidden` (the few milliseconds before Radix un-hides it and returns focus). Focus on
 * `<body>` is not a sign by itself: it is also an ordinary page's resting state.
 */
export const pageHeld = () => dialogOpen() || document.querySelector(HIDDEN) !== null;

/**
 * Calls `say` now when the page is not held (`pageHeld`); otherwise once the dialog has closed and
 * focus is back, a frame later. Returns a cancel.
 */
export function afterDialogs(say: () => void): () => void {
  if (!pageHeld()) {
    say();
    return () => {};
  }
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    if (dialogOpen()) {
      clearTimeout(timer);
      timer = undefined;
      return;
    }
    const at = document.activeElement;
    if (!document.querySelector(HIDDEN) && at && at !== document.body) release();
    else timer ??= setTimeout(release, RETURN_WAIT_MS);
  };
  const observer = new MutationObserver(check);
  const watch = () => {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-aria-hidden', 'role'],
    });
    document.addEventListener('focusin', check);
  };
  const unwatch = () => {
    observer.disconnect();
    document.removeEventListener('focusin', check);
    clearTimeout(timer);
    timer = undefined;
  };
  function release() {
    unwatch();
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (dialogOpen()) watch();
      else say();
    });
  }
  watch();
  // Held by a leftover marker alone, nothing may change on the page: check once now, which also
  // starts the RETURN_WAIT_MS limit when no dialog is in the document.
  check();
  return () => {
    unwatch();
    cancelAnimationFrame(frame);
  };
}
