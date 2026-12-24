'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

/**
 * One part of the day that folds to one line once finished (FAM-1 12c-iii; D38, plan
 * `fam-1-12c-iii-collapse.md` §1 and §4): a workout card here, Bodyweight and Life in PR 2.
 *
 * **Folded only when the person arrives to it finished.** `useState(finished)` is read once, when the
 * part mounts: a new visit (opening the page, a reload, another day or athlete and back). What is
 * finished during a visit stays open, so nothing moves under a thumb. After that, the part opens by
 * itself when it stops being finished or turns busy (a backstop) (another phone's un-tick, a `closed_day`), opens on a tap on
 * its line, and folds on "Collapse". Nothing is stored.
 *
 * **Focus** (§4): after a tap on the line it goes to "Collapse" (or the part's name, when "Collapse"
 * is not offered because the part is busy); after "Collapse", to the line. Moved by one counter per
 * target, bumped in the tap's handler, and an effect that lists only that counter: so it runs after a
 * tap and never after a change the data caused, and a mount (or StrictMode's second run) moves none.
 * When a control goes **by itself** while it holds focus, the open part's name takes it. Decided
 * after the commit, not in the ref cleanup: a cleanup also runs for StrictMode's simulated detach in
 * development, where the node stays connected, so only a node that has really left (and taken focus
 * with it) hands focus on.
 *
 * **An item's card that goes while it holds focus** hands it to the name in the same way (`cardRef`,
 * on each card's `<li>`): a refresh that removes an item's prescription replaces its card, since the
 * card is keyed by the prescription. That hand-off never scrolls: a ✓ takes focus on a tap, and a
 * long workout jumping up to its name would put another row under the thumb (invariant 24).
 */
export function useCollapse(finished: boolean, held = false) {
  const [folded, setFolded] = useState(finished);
  // Unfinished now (an un-tick arrived, the day closed), or busy (a backstop: nothing is ever
  // busy behind a line): open for the rest of the visit.
  if (folded && (!finished || held)) setFolded(false);
  const bodyId = useId();

  const line = useRef<HTMLButtonElement | null>(null);
  const collapseButton = useRef<HTMLButtonElement | null>(null);
  const name = useRef<HTMLElement | null>(null);
  /** A tap is moving focus itself: a control that leaves now hands nothing on. */
  const tapping = useRef(false);

  const [toCollapse, setToCollapse] = useState(0);
  const [toLine, setToLine] = useState(0);
  useEffect(() => {
    if (toCollapse === 0) return;
    tapping.current = false;
    // Never held here: a folded part that turns busy opens at once, so a tap always finds Collapse
    // offered. Busy arriving just after the tap is the held effect below's.
    (collapseButton.current ?? name.current)?.focus();
  }, [toCollapse]);
  useEffect(() => {
    if (toLine === 0) return;
    tapping.current = false;
    // The workout may have stopped being finished in the same moment: no line, so its name.
    (line.current ?? name.current)?.focus();
  }, [toLine]);

  // "Collapse" held (busy, or not finished) while it has focus: the name takes focus, so it never
  // drops to the page from a button that stays in place but cannot be used.
  /**
   * Whether "Collapse" was the last thing focused: set by its own focus, cleared by focus anywhere
   * else. A browser blurs a focused button that turns disabled without focusing anything, so this
   * stays true exactly then.
   */
  const collapseHadFocus = useRef(false);
  // A tap anywhere else is the person leaving it, even where it moves no focus (Safari focuses no
  // tapped button; text takes none), so a later hold never pulls focus or the page back here.
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      collapseHadFocus.current = event.target === collapseButton.current;
    };
    const onPointerDown = (event: PointerEvent) => {
      const button = collapseButton.current;
      if (!button || !(event.target instanceof Node) || !button.contains(event.target)) {
        collapseHadFocus.current = false;
      }
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, []);
  // "Collapse" held (busy, or not finished) while it had focus: the name takes focus, whether the
  // button still holds it (jsdom) or a browser dropped it to the page when it was disabled.
  useEffect(() => {
    if (!held || !collapseHadFocus.current) return;
    const active = document.activeElement;
    if (active === collapseButton.current || !active || active === document.body) {
      collapseHadFocus.current = false;
      name.current?.focus();
    }
  }, [held]);

  /**
   * `node` is going: if it holds focus and no tap moved it, the open name takes focus once the
   * commit is done, if the node really left and focus fell to the page.
   */
  const handOn = useCallback((node: HTMLElement, options?: FocusOptions) => {
    if (tapping.current || !node.contains(document.activeElement)) return;
    queueMicrotask(() => {
      if (node.isConnected) return; // StrictMode's simulated detach: it never left
      const active = document.activeElement;
      if (active && active !== document.body) return; // focus is somewhere on purpose
      name.current?.focus(options);
    });
  }, []);
  /** A control's ref: kept in its slot, and handed on when it goes. */
  const watched = useCallback(
    (slot: { current: HTMLElement | null }) => (node: HTMLElement | null) => {
      if (!node) return;
      slot.current = node;
      return () => {
        if (slot.current === node) slot.current = null;
        handOn(node);
      };
    },
    [handOn],
  );
  /** Every item card's ref. Stable, so it never re-renders a memoized card. */
  const cardRef = useCallback(
    (node: HTMLLIElement | null) => {
      if (!node) return;
      return () => handOn(node, { preventScroll: true });
    },
    [handOn],
  );
  const lineRef = useCallback((node: HTMLButtonElement | null) => watched(line)(node), [watched]);
  const collapseRef = useCallback(
    (node: HTMLButtonElement | null) => watched(collapseButton)(node),
    [watched],
  );
  /** The open part's name span: the focus target when a control leaves by itself. */
  const nameRef = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    name.current = node;
    return () => {
      if (name.current === node) name.current = null;
    };
  }, []);

  return {
    folded,
    bodyId,
    lineRef,
    collapseRef,
    nameRef,
    cardRef,
    open: () => {
      tapping.current = true;
      setFolded(false);
      setToCollapse((n) => n + 1);
    },
    collapse: () => {
      tapping.current = true;
      setFolded(true);
      setToLine((n) => n + 1);
    },
  };
}
