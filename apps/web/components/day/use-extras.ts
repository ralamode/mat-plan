'use client';

import { newId, ROW_REFUSAL, type DayExtra, type ExtraResult } from '@mat-plan/shared';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { isNowhere } from '@/lib/a11y/focus-handoff';

import { EXTRA_COPY, extraRefusalCopy, type RefusalCopy } from './day-copy';
import { useDay } from './day-context';
import { extraText } from './extra-values';

/** Marks the Undo line's `<li>`, so focus can find its button. */
export const EXTRAS_UNDO_ATTR = 'data-extras-undo';

/**
 * **Extras' Remove and Undo, and where focus goes after each extras write** (Beta 1 L11; chunk 3a
 * L1-4, its focus table). The three writes are the day's own (`useDay().actions`, pinned like the
 * row writes); a member the route has not wired hides its control.
 *
 * - **Remove** keeps focus on its button for the round trip (`aria-disabled`, never `disabled`),
 *   then hands it to Undo, the list's last `<li>`.
 * - **Undo** is offered for the last extra removed, until the next extras write on the day (an Add
 *   or another Remove) or the page is left: `DayBody` is keyed by athlete and day, so this state goes
 *   with it. It restores through `restoreExtra` with one `clientId`, which a retry resends.
 * - **Focus is handed, never pulled**: a target is focused once it is on screen, and only while
 *   focus is "nowhere" (`isNowhere`) or inside the section. A person who moved on keeps their place.
 */

/** The last extra removed: what Undo puts back. `dead`: a refusal left nothing to undo. */
type Gone = { extra: DayExtra; clientId: string; dead: boolean };

/** Where focus goes next, once the target is on screen (the focus table). */
type ExtrasFocus = { to: 'extra'; id: string } | { to: 'undo' } | { to: 'heading' };

/** A refusal shown in place: under the card (`at` its entry) or on the Undo line. */
type Failure = { at: string; copy: RefusalCopy };

/** The Undo line's key in `Failure.at`: an entry id is a UUID, so it never collides. */
export const UNDO_AT = 'undo';

/**
 * What the section lists is the plan's `extras`, as it is: each write's action re-reads the day in
 * its own answer, as the row writes do, and `reload` asks again. Nothing is hidden or added here
 * ahead of a read, so the list never says what the database does not.
 */
export function useExtras(section: RefObject<HTMLElement | null>) {
  const { actions, announce, reload, closeDay, profilePublicId, day } = useDay();
  const [gone, setGone] = useState<Gone | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  // Set by an event; each commit after it looks for the target (a new extra waits for its read).
  const focus = useRef<ExtrasFocus | null>(null);

  useEffect(() => {
    const want = focus.current;
    const root = section.current;
    if (!want || !root) return;
    const target =
      want.to === 'extra'
        ? root.querySelector<HTMLElement>(`[data-extra="${want.id}"]`)
        : want.to === 'undo'
          ? root.querySelector<HTMLElement>(`[${EXTRAS_UNDO_ATTR}] button`)
          : root.querySelector<HTMLElement>('h3');
    if (!target) return;
    focus.current = null;
    const active = document.activeElement;
    if (!isNowhere(active, null) && !root.contains(active)) return;
    target.focus();
  });

  /** Remove one extra (L11). Refusals show under its card; `closed_day` closes the day. */
  const remove = useCallback(
    async (extra: DayExtra) => {
      const write = actions.removeExtra;
      if (!write || removing !== null) return;
      setRemoving(extra.entryPublicId);
      setFailure(null);
      const result = await settle(
        write({ profilePublicId, day, entryPublicId: extra.entryPublicId, clientId: newId() }),
      );
      setRemoving(null);
      if (result.ok) {
        setGone({ extra, clientId: newId(), dead: false });
        if (actions.restoreExtra) focus.current = { to: 'undo' };
        else {
          announce(EXTRA_COPY.removed(extra.name));
          focus.current = { to: 'heading' };
        }
        reload();
        return;
      }
      if (result.reason === ROW_REFUSAL.closed_day) return closeDay();
      const copy = extraRefusalCopy(result.reason, extra.name);
      setFailure({ at: extra.entryPublicId, copy });
      // Focus stays on Remove, so its new description is not read: the sentence is said.
      announce(copy.message);
    },
    [actions, removing, profilePublicId, day, announce, reload, closeDay],
  );

  /** Undo of the last Remove: restores it, and focus goes to it once it is listed again. */
  const undo = useCallback(async () => {
    const write = actions.restoreExtra;
    const now = gone;
    if (!write || !now || now.dead || undoing) return;
    setUndoing(true);
    setFailure(null);
    const result = await settle(
      write({
        profilePublicId,
        day,
        entryPublicId: now.extra.entryPublicId,
        clientId: now.clientId,
      }),
    );
    setUndoing(false);
    if (result.ok) {
      setGone(null);
      focus.current = { to: 'extra', id: now.extra.entryPublicId };
      reload();
      return;
    }
    if (result.reason === ROW_REFUSAL.closed_day) {
      // For good, as the refusals below: nothing is left to undo, and Undo's button goes. Focus is
      // `closeDay`'s: the day's closed notice takes it, as after any write the closed day refuses.
      setGone({ ...now, dead: true });
      return closeDay();
    }
    const copy = extraRefusalCopy(result.reason, now.extra.name);
    // A retry keeps Undo (and its `clientId`); any other refusal leaves nothing to undo.
    // Undo's button goes with it, so focus goes to the Extras heading (the focus table).
    if (result.reason !== ROW_REFUSAL.retry && result.reason !== ROW_REFUSAL.own_hidden) {
      setGone({ ...now, dead: true });
      focus.current = { to: 'heading' };
    }
    setFailure({ at: UNDO_AT, copy });
    announce(copy.message);
  }, [actions, gone, undoing, profilePublicId, day, announce, reload, closeDay]);

  /**
   * An Add landed (the sheet's `onReturned`, focus back on its opener): it is the next extras write,
   * so Undo is withdrawn; the result is said, and focus goes to the new extra once it is listed.
   */
  const added = useCallback(
    (
      name: string,
      result: Extract<ExtraResult, { ok: true }>,
      trackingType: DayExtra['trackingType'],
    ) => {
      setGone(null);
      setFailure(null);
      announce(EXTRA_COPY.added(name, extraText({ ...result, trackingType })));
      focus.current = { to: 'extra', id: result.entryPublicId };
    },
    [announce],
  );

  return {
    gone,
    removing,
    undoing,
    failure,
    remove,
    undo,
    added,
    reload,
  };
}

/** A write's answer; a rejection (a dropped connection) is a `retry`, as the row writes treat it. */
async function settle(write: Promise<ExtraResult>): Promise<ExtraResult> {
  try {
    return await write;
  } catch {
    return { ok: false, reason: ROW_REFUSAL.retry };
  }
}
