'use client';

import type { DayActions } from '@mat-plan/shared';
import { createContext, useContext } from 'react';

import type { AnnouncementKind } from './announcements';
import type { RowWriteKind } from './row-values';

/**
 * What every row of one day shares (FAM-1 step 13): who and when, the actions, whether the day can
 * be written, and the screen's one live region and failure count.
 *
 * Provided by `DayScreen` under a key of athlete and day, so nothing a row holds (typed text, a
 * failure, an un-tick token) survives into another day: the page moves between days with `?d=` and
 * the same workout has the same ids every week (UX panel, step 13).
 */
export type DayContextValue = {
  profilePublicId: string;
  day: string;
  actions: DayActions;
  /** The day cannot be written: not writable, or a write already answered `closed_day`. */
  readOnly: boolean;
  /** An empty reps field copies the set before (L4): `DayScreenProps.copiesReps`. */
  copiesReps: boolean;
  /** Says a sentence in the screen's live region. */
  /** `elsewhere`: another phone's change, said beside this phone's sentence (`announcements.ts`). */
  announce(message: string, kind?: AnnouncementKind): void;
  /** A row reports a failed save, or that it has none any more, so its workout can count them. */
  setRowFailed(rowKey: string, failed: boolean): void;
  /**
   * A row reports the write it has in flight, or none any more (`null`), so the page can warn before
   * it is left, and its workout holds "Done ✓" while a ✓ or un-tick is saving (PERF-3 1b).
   */
  setRowPending(rowKey: string, write: RowWriteKind | null): void;
  /**
   * A row reports what it shows (`true`: logged), or `undefined` when it leaves, so its workout's
   * count follows it at the tap (PERF-3 1b; `shownProgress`). The same report as its set table's
   * (`onShown`, 1a); read only by `shownProgress` (day-page.md invariant 26).
   */
  setRowShown(rowKey: string, shown: boolean | undefined): void;
  /**
   * A row reports work not yet saved that is not a write in flight (a Change typed over, an added
   * set not ticked), or none any more, so its workout does not offer "Collapse" over it (12c-iii).
   */
  setRowBusy(rowKey: string, busy: boolean): void;
  /**
   * A row reports, once, that it holds a stored entry this visit: a ✓ or re-tick that landed, a
   * Change, an un-tick, or the page's data showing one. Never un-reported: an un-ticked entry is
   * still stored (RG38). Read by the workout's "started" (the card's Move day line).
   */
  setRowStored(rowKey: string): void;
  /** The first `closed_day` turns the whole screen read-only. */
  closeDay(): void;
  /**
   * Pins the day shown in the URL, as before a write, and says whether the device's midnight has
   * passed since the day was opened: "today" is then yesterday, and nothing can be added to it.
   */
  pinDay(): boolean;
  /** Re-reads the page's data, keeping every row's typed text. */
  reload(): void;
};

export const DayContext = createContext<DayContextValue | null>(null);

export function useDay(): DayContextValue {
  const value = useContext(DayContext);
  if (!value) throw new Error('useDay: a day row rendered outside DayScreen');
  return value;
}
