'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import { EARLY_TAP_ATTRIBUTE } from '@/lib/early-tap';

import type { RowField } from './row-values';
import type { RowChange } from './use-change';
import type { useRow } from './use-row';

/** The kept taps, sent one at a time: each row renders before the next row's tap is read. */
let turn: Promise<void> = Promise.resolve();

/**
 * **What a person did to a row before the page's scripts took it over** (day-page.md invariant 33;
 * `lib/early-tap.ts` hears the tap).
 *
 * 1. 🔴 **Typed text first.** React leaves the typed text on screen when it hydrates, but the row's
 *    state starts from its defaults, so the next render wipes it and the next ✓ logs the
 *    prescription's load over the one typed. Each field's text is copied in, tapped or not.
 * 2. **Then the kept ✓**, from a later render, so it reads the copied text. It is an ordinary
 *    ✓, refusals included (`pressEarly`). It never moves focus. In page order, each after the row before has rendered, because an empty
 *    reps field copies the set before as it shows (L4).
 *
 * Nothing to do on a row the browser itself rendered: its fields already show its state.
 */
export function useEarlyInput(
  r: ReturnType<typeof useRow>,
  change: RowChange,
  inputs: RefObject<Partial<Record<RowField, HTMLInputElement | null>>>,
  tickRef: RefObject<HTMLButtonElement | null>,
) {
  const [tapped, setTapped] = useState(false);
  const takeOver = useEffectEvent(() => {
    for (const [name, input] of Object.entries(inputs.current)) {
      const field = name as RowField;
      if (!input) continue;
      const row = change.fields.includes(field) ? change : r;
      if (input.value !== row.text[field]) row.setText(field, input.value);
    }
    const tick = tickRef.current;
    if (!tick?.hasAttribute(EARLY_TAP_ATTRIBUTE)) return;
    tick.removeAttribute(EARLY_TAP_ATTRIBUTE);
    r.holdEarly();
    setTapped(true);
  });
  // Before the paint, so the mark and the ✓'s own look never show together.
  useLayoutEffect(() => takeOver(), []);

  const send = useEffectEvent(() => void r.pressEarly());
  useEffect(() => {
    if (!tapped) return;
    let gone = false;
    // From a new task, not a microtask: when the tap itself made React hydrate this row, a microtask
    // could run between React's two click listeners. `holdEarly` guards that case too.
    turn = turn.then(
      () =>
        new Promise<void>((done) => {
          setTimeout(() => {
            done();
            if (!gone) flushSync(() => send());
          });
        }),
    );
    return () => {
      gone = true;
    };
  }, [tapped]);
}
