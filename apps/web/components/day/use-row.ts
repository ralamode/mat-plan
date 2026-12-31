'use client';

import {
  hasSetRows,
  LATE_GRACE_MS,
  newId,
  ROW_REFUSAL,
  slotQuantity,
  VALUE_ORIGIN,
  type DayItem,
  type DayRow,
  type DayWorkout,
  type HeldRow,
  type RowCopy,
  type RowRefusal,
  type RowResult,
  type RowValues,
  type Unit,
  sameRowValues,
} from '@mat-plan/shared';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import { TICK_DOUBLE_TAP_MS } from '@/lib/constants';

import { useDay } from './day-context';
import { DAY_COPY, refusalCopy, TYPED_PROBLEM_COPY } from './day-copy';
import {
  EMPTY_TEXT,
  fieldsOf,
  otherUnitLoad,
  otherUnitOf,
  readTyped,
  sameText,
  spokenValues,
  targetQuantity,
  textOf,
  type RowField,
  type RowText,
  type RowWriteKind,
  unitSpoken,
} from './row-values';

/**
 * One row's writes: ✓, un-tick, re-tick and a Change's amend (FAM-1 steps 13, 13b and 13b-ii; plan
 * D13, D20, D24). The same hook serves a single row and each set of a set table; a Change's editing
 * is `use-change.ts`, which calls `amend` here.
 *
 * **What the row shows** is the page's data (`row.logged`) corrected by what this page visit did:
 * - a ✓ in flight shows as logged at once (optimistic, D24);
 * - a ✓ that succeeded shows its result until the page's data catches up;
 * - an un-tick shows the row empty, keeps the entry's `hiddenAt` token and the old number in the
 *   field, so ✓ with the field untouched re-ticks the same entry (D20). A changed or emptied field
 *   is a new ✓ instead, because a re-tick restores the old numbers, not the typed ones.
 *
 * **One ✓ attempt, one `clientId`** (day-page.md invariant 11): a retry with the same numbers
 * reuses it; different numbers mint a new one, or the server would answer with the first attempt's
 * numbers.
 *
 * **A rejected promise is a `retry`.** The contract's actions never throw for a refusal, but a
 * dropped connection rejects, and a row left ticked by it would claim a save that never happened.
 *
 * **A tap during a ✓ or un-tick is kept** (PERF-3 PR 3; day-page.md invariant 22): one slot per
 * row, in this hook's state, the last tap winning and a tap that undoes it clearing it. It is sent
 * from an effect once the save lands, through `send`, so it reads the row as it is then (a ✓ that
 * re-ticks only when nothing new was typed, invariant 11), never from the settling closure. Until
 * the row is quiet it shows the last tap, holds the dashed ✓ and shows its numbers as text, so no
 * field comes and goes under a thumb and nothing can be typed while a write may still overwrite it.
 */

type Logged = { entryPublicId: string; values: RowValues };
/**
 * - `logged`: this visit's ✓ or re-tick, until the page's data shows the entry. A ✓ after an
 *   un-tick may answer with the SAME entry id (a writer may revive the hidden entry rather than add one),
 *   so data still showing that entry with the numbers it held before the ✓ (`planValues`) has not
 *   caught up, and the override holds.
 * - `amended`: this visit's Change (13b-ii). An amend keeps the entry's id, so the data showing the
 *   entry is not enough: the override holds until the data shows the amended numbers, or until the
 *   data moves on from what it held at the time (another phone changed the row since).
 * - `unticked`: this visit's un-tick, with the token a re-tick needs. `sawEmpty` records that the
 *   page's data has shown the set empty since: until then, data still showing the entry is data
 *   that has not caught up; after it, the entry shown again (possibly the same id: another phone's
 *   ✓, or this phone's ✓ whose answer was lost) is the truth, and the override ends.
 *
 * `copiedFrom` (L4, chunk 3a § L1-2): the set the entry's reps say they came from, as this visit
 * predicted it (`readTyped`): a write's answer carries no origins, so the logged cell reads this
 * until the page's data takes over, and an un-tick keeps it for the re-tick that restores it.
 */
type Override = (
  | ({ kind: 'logged'; planValues: RowValues | null } & Logged)
  | ({ kind: 'amended'; lagging: RowValues[]; planShown: boolean } & Logged)
  | ({ kind: 'unticked'; hiddenAt: string | null; sawEntry: boolean; sawEmpty: boolean } & Logged)
) & { copiedFrom: number | null };

/** The set a stored row's reps were copied from (L4), read from its origins; `null` otherwise. */
function copiedFromOrigins(origins: { reps?: { origin: string; set?: number } } | undefined) {
  const reps = origins?.reps;
  return reps?.origin === VALUE_ORIGIN.copied ? (reps.set ?? null) : null;
}
/**
 * A row's message.
 * - `counts`: a ✓ that did not save, which the workout counts as "not saved". A number the field
 *   refused before any write was never a save, so it does not count.
 * - `invalid`: the number is the problem, so the field is marked and takes focus; never for
 *   "Couldn't save".
 */
type RowError = {
  message: string;
  reload: boolean;
  counts: boolean;
  invalid: boolean;
  /** The field a refused number is in, so that field is the one marked and focused. */
  field?: RowField;
  /** The write that failed: a Change's message is cleared when its edit is abandoned. */
  write?: RowWriteKind;
  /** H9's refusal (`retypeLoad`), which names both units, so the other-unit line steps aside. */
  otherUnit?: true;
};

const RETRY: RowResult = { ok: false, reason: ROW_REFUSAL.retry };

/**
 * Whether a ✓ refused for this reason says THIS ATTEMPT stored nothing (L7's Remove set). Only these
 * leave a never-stored row removable: `retry` and `own_hidden` may have stored it (a lost answer, a
 * hidden entry under this attempt's id), and `slot_taken` says the set IS logged, by another phone
 * (correctness review of L1-5, P1-1). It is not a promise that the slot is empty: the writer judges
 * `program_changed`, `not_scheduled` and `bad_value` before it looks at the slot, so another phone's
 * set may be there; each of those asks for a reload, which shows it. A `Record`, so a new refusal
 * word is a compile break here, never removable by default.
 */
const NOTHING_STORED: Record<RowRefusal, boolean> = {
  program_changed: true,
  not_scheduled: true,
  closed_day: true,
  bad_value: true,
  not_found: true,
  // An extra's word: no row write answers it.
  limit_reached: true,
  slot_taken: false,
  own_hidden: false,
  retry: false,
};

async function settle(write: () => Promise<RowResult>): Promise<RowResult> {
  try {
    return await write();
  } catch {
    return RETRY;
  }
}

/**
 * Whether a row can be written (`canWrite`: ✓, un-tick, re-tick) and logged anew (`canLog`: a new
 * entry needs both ids, so a row whose prescription was removed can only be ticked back). One rule,
 * read by every row and by the set table's "+ Add set".
 */
export function rowAccess(readOnly: boolean, workout: DayWorkout, item: DayItem) {
  const canWrite = !readOnly && workout.scheduled;
  const canLog = canWrite && workout.workoutPublicId !== null && item.prescriptionPublicId !== null;
  return { canWrite, canLog };
}

/**
 * The row's name in sentences and labels: the item, and the set where it is one of several, so a
 * screen reader hears which set was logged.
 */
export function rowName(item: DayItem, row: DayRow): string {
  return hasSetRows(item.trackingType) ? DAY_COPY.setLabel(item.name, row.set) : item.name;
}

/** A row's fields as it opens: the numbers the read says an un-ticked set held, or empty (L5). */
function openingText(item: DayItem, row: DayRow): RowText {
  return row.logged === null && row.unticked ? textOf(item, row.unticked.values) : EMPTY_TEXT;
}

/**
 * A workout's identity on the screen. Once the workout is purged it has no id, so its place in the
 * day and its frozen name stand in (two purged workouts may share a name).
 */
export function workoutKeyOf(workout: DayWorkout, index: number): string {
  return workout.workoutPublicId ?? `purged:${index}:${workout.name}`;
}

/**
 * A card's identity on the screen: its workout, and its item's key there. The key is the
 * prescription's id, or, once that was removed, the one `useItemsShownThisVisit` gives the item.
 */
export function cardKeyOf(workoutKey: string, itemKey: string): string {
  return `${workoutKey}/${itemKey}`;
}

/** A row's identity on the screen: its card, then its set. */
export function rowKeyOf(cardKey: string, row: Pick<DayRow, 'set'>): string {
  return `${cardKey}/${row.set}`;
}

/** Whether a row key belongs to a workout: the one place that reads the key's format back. */
export function rowIsIn(workoutKey: string, rowKey: string): boolean {
  return rowKey.startsWith(`${workoutKey}/`);
}

/**
 * A set row's report to its set table of what it shows (`true`: logged), so the card's "all done"
 * look follows its rows (PERF-3 1a); `undefined` when the row leaves. Read only by `SetItem`'s
 * `allDone` (day-page.md invariant 26).
 */
export type ShownReport = (set: number, shown: boolean | undefined) => void;

/** A write in flight. An un-tick keeps the numbers it removes, shown as text until the row is quiet. */
type Pending =
  | { write: 'tick'; shown: RowValues; copiedFrom: number | null }
  | { write: 'untick'; values: RowValues }
  | { write: 'amend'; values: RowValues };

/**
 * A tap kept while a ✓ or un-tick saves (PERF-3 PR 3): what the person asked the row to show, not
 * a toggle, so a row that already shows it when the save lands (another phone's ✓ of the same set)
 * sends nothing, and never hides that phone's entry. A refused save drops it (`fail`).
 */
type KeptTap = { want: 'logged' | 'unlogged' };

export function useRow(
  workout: DayWorkout,
  cardKey: string,
  item: DayItem,
  row: DayRow,
  onShown?: ShownReport,
  /**
   * What an empty reps field on this set copies (L4, chunk 3a § L1-2): `rowCopy`'s answer over the
   * rows as the set table shows them, `null` where the page does not copy (`copiesReps` unset) or
   * nothing is copied. Its placeholder, whether an empty ✓ can log, and what that ✓ shows.
   */
  copy: RowCopy | null = null,
) {
  const day = useDay();
  const rowKey = rowKeyOf(cardKey, row);

  /**
   * The fields. A set the read lists as `unticked` opens holding its numbers (Beta 1 L5 across a
   * reload, chunk 3a L1-1), seeded once, at mount: a later refresh never overwrites the fields.
   * `textOf` leaves out a held load in another unit than the item's (#962 E2), so that field shows
   * the prescription, which an empty ✓ stores.
   */
  const [text, setTextState] = useState<RowText>(() => openingText(item, row));
  /**
   * The unit an un-tick, or the read's `unticked` at mount, filled the quantity field in. 🔴 If the
   * item's unit changes after that, the number is cleared: the field is in the item's unit, and
   * `27.5` filled from lb must never go out as 27.5 kg (a load in the wrong unit is an injury risk).
   */
  const [filledUnit, setFilledUnit] = useState<Unit | null>(() =>
    openingText(item, row).quantity === '' ? null : item.unit,
  );
  if (filledUnit !== null && filledUnit !== item.unit) {
    setFilledUnit(null);
    setTextState((was) => ({ ...was, quantity: '' }));
  }
  const [error, setError] = useState<RowError | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [override, setOverride] = useState<Override | null>(null);
  const [attempt, setAttempt] = useState<{ clientId: string; values: RowValues } | null>(null);
  /**
   * The tap kept during a ✓ or un-tick (PERF-3 PR 3). This row's only, never Clear's or a notice's.
   * The state is read by what the row shows and by `busy` (which `amend` and `press` check). The
   * SLOT is read as it is now, through `keptNow` (its mirror, written only by `keep`), because a tap
   * can land after a write starts or lands and before the next render: by `press` (a tap clears it
   * or keeps one), the effect that hands it to `send`, and `fail`, in the settling closure. What a
   * tap TOGGLES is what is on screen: the committed render's `logged` (#845, F1). `send(kept)`
   * compares `want` with what is stored, which decides WHETHER a write is sent, never its numbers
   * (`send` reads those from the row). `fail` drops it with `keep(null)` in the batch that shows the
   * refusal: a tap kept behind a write asks for what that write's refusal leaves the row showing,
   * so it must not stay kept, or the row would look busy under its refusal and the kept tap would
   * reach the effect (#845, F2).
   */
  const [keptTap, setKeptTap] = useState<KeptTap | null>(null);
  const keptNow = useRef<KeptTap | null>(null);
  function keep(next: KeptTap | null) {
    keptNow.current = next;
    setKeptTap(next);
  }
  /** What a write that landed says, held until the row is quiet: one sentence per quiet row. */
  const [toSay, setToSay] = useState<{ text: string } | null>(null);
  /** When the last tap was accepted (its `event.timeStamp`): a double tap is ignored (decided 2). */
  const lastTap = useRef(Number.NEGATIVE_INFINITY);
  /** Taps made before this are part of a ✓ kept from before hydration (`holdEarly`). */
  const earlyUntil = useRef(Number.NEGATIVE_INFINITY);
  /**
   * When this row's last Change landed (`performance.now()`, the clock `event.timeStamp` reads), so
   * a ✓ just after it confirms the set rather than un-ticking it (L6's grace, `press`). Only a
   * Change that was answered sets it (one refused for another phone's number too: that ✓ would un-tick
   * their set), and the ✓ it excuses clears it: one grace per Change.
   */
  const changeLanded = useRef(Number.NEGATIVE_INFINITY);
  /**
   * The numbers this row sent for its entry and got no answer for (`retry`): any of them may be what
   * is stored, and finding one there is this phone's own save, not another's. Only while the row still
   * shows what it showed then (`shown`): once it has moved on, a later match is another phone's.
   */
  const unanswered = useRef<{
    entryPublicId: string;
    shown: RowValues;
    values: RowValues[];
  } | null>(null);

  const fromPlan = row.logged;
  // When the page's data changes this row (a reload, another phone), an old message no longer
  // describes it.
  const [seenEntry, setSeenEntry] = useState(fromPlan?.entryPublicId ?? null);
  if ((fromPlan?.entryPublicId ?? null) !== seenEntry) {
    setSeenEntry(fromPlan?.entryPublicId ?? null);
    setError(null);
  }
  // Once the page's data shows the entry this visit logged, the data is the truth again.
  if (
    override?.kind === 'logged' &&
    fromPlan?.entryPublicId === override.entryPublicId &&
    (sameRowValues(fromPlan.values, override.values) ||
      override.planValues === null ||
      !sameRowValues(fromPlan.values, override.planValues))
  ) {
    setOverride(null);
  }
  // A Change holds until the data shows its numbers, or the data has moved on without them (the
  // entry went, or another phone changed it). Data that has not caught up with this visit's ✓ yet
  // (`planValues` null, nothing in the data) keeps it.
  if (override?.kind === 'amended') {
    // The data shown the entry since the Change was sent counts as shown: its going later is news.
    if (fromPlan?.entryPublicId === override.entryPublicId && !override.planShown) {
      setOverride({ ...override, planShown: true });
    }
    const caughtUp =
      fromPlan?.entryPublicId === override.entryPublicId &&
      sameRowValues(fromPlan.values, override.values);
    // The data may still show what it, or this visit, held before the Change (`lagging`); any other
    // numbers are another phone's.
    const movedOn = fromPlan
      ? fromPlan.entryPublicId !== override.entryPublicId ||
        !override.lagging.some((values) => sameRowValues(values, fromPlan.values))
      : override.planShown;
    if (caughtUp || movedOn) setOverride(null);
  }
  if (override?.kind === 'unticked') {
    const showsEntry = fromPlan?.entryPublicId === override.entryPublicId;
    // A refresh from before the un-tick (this visit's ✓ arriving late) shows the entry first: only
    // an empty seen AFTER the data has shown the entry means the data has caught up.
    if (showsEntry && !override.sawEntry) setOverride({ ...override, sawEntry: true });
    if (!fromPlan && override.sawEntry && !override.sawEmpty) {
      setOverride({ ...override, sawEmpty: true });
    }
    // Logged again after the data caught up with the un-tick, or another entry: the data is right.
    if (fromPlan && (override.sawEmpty || fromPlan.entryPublicId !== override.entryPublicId)) {
      setOverride(null);
    }
  }
  const unticked =
    override?.kind === 'unticked' &&
    (!fromPlan || fromPlan.entryPublicId === override.entryPublicId)
      ? override
      : null;
  // This visit's own ✓ wins over data that has not caught up with it yet.
  const settled: Logged | null = unticked
    ? null
    : override?.kind === 'logged' || override?.kind === 'amended'
      ? override
      : fromPlan;
  /** A tap is kept, to be sent (or let go, if the row already shows it) once the save lands. */
  const tapKept = keptTap !== null;
  /** Not quiet: a write in flight, or a tap kept behind one. */
  const busy = pending !== null || tapKept;
  /**
   * The row holds a stored entry, or has this visit: a ✓ or re-tick that landed, a Change, an
   * un-tick (its entry is hidden, not gone), or the page's data showing one. Latched for the visit,
   * so a set that was ever stored is never "not logged yet" again (L7's Remove set), and reported
   * once to the day, which starts the workout on it (the card's Move day line).
   */
  const holdsEntry = settled !== null || unticked !== null;
  const [wasStored, setWasStored] = useState(holdsEntry);
  if (holdsEntry && !wasStored) setWasStored(true);
  const stored = holdsEntry || wasStored;
  /**
   * A ✓ of this row got an answer that does not say nothing was stored (`NOTHING_STORED`): `retry`
   * (a dropped connection included, `settle`), `own_hidden` or `slot_taken`. The entry may exist (or
   * does, on another phone), so the row is never offered
   * as "not logged yet" (L7's Remove set) for the rest of the visit; "Try again" resends the same
   * `clientId`, which settles it (UX review of L1-5, P1-1).
   */
  const [unsure, setUnsure] = useState(false);
  /** The set the settled entry's reps were copied from (L4): this visit's prediction, else the read's. */
  const settledCopiedFrom: number | null =
    settled === null
      ? null
      : override?.kind === 'logged' || override?.kind === 'amended'
        ? override.copiedFrom
        : copiedFromOrigins(fromPlan?.origins);
  /** What the row holds through a ✓ or un-tick and the tap kept behind it. */
  const through: RowValues | null =
    pending?.write === 'tick'
      ? pending.shown
      : pending?.write === 'untick'
        ? pending.values
        : (settled?.values ?? unticked?.values ?? null);
  /** What the row shows once a ✓ or un-tick lands (or now); for a Change, see the returned `saved`. */
  const saved: RowValues | null =
    pending?.write === 'tick'
      ? pending.shown
      : pending?.write === 'untick'
        ? null
        : (settled?.values ?? null);
  /** Shown logged or not as the last tap left it. */
  const logged: RowValues | null = keptTap
    ? keptTap.want === 'logged'
      ? (saved ?? through)
      : null
    : saved;
  /** The set the reps the row shows logged were copied from (L4): its logged cell's "as set n". */
  const copiedFrom: number | null =
    logged === null
      ? null
      : pending?.write === 'tick'
        ? pending.copiedFrom
        : settled
          ? settledCopiedFrom
          : (unticked?.copiedFrom ?? null);
  /** The entry a Change edits: only once stored, so never during a ✓, an un-tick or a kept tap. */
  const entry: Logged | null =
    pending?.write === 'tick' || pending?.write === 'untick' || tapKept ? null : settled;

  /**
   * PERF-3: what this row shows (logged or not), told to its set table (`onShown`, 1a: the card's
   * tint) and to the day (`setRowShown`, 1b: the workout's count), so both change in the same paint
   * as the row. One report, two readers. **The layout effect below is what makes it correct**:
   * after every commit it reports what the row shows if that differs from the last report, before
   * the paint. `start` (a ✓ or un-tick begins) and `fail` (a refused ✓) also report in the batch
   * that changes the row; that only saves the second render pass (pinned by the Profiler tests in
   * `set-rows.test.tsx`). `live` is false once the row has left: a write that settles after that
   * reports nothing.
   */
  const { setRowShown, setRowPending } = day;
  const showsLogged = logged !== null;
  const report = useRef<{ live: boolean; shown: boolean | undefined }>({
    live: false,
    shown: undefined,
  });
  function reportShown(next: boolean) {
    if (!report.current.live) return;
    report.current.shown = next;
    onShown?.(row.set, next);
    setRowShown(rowKey, next);
  }
  const { set } = row;
  useLayoutEffect(() => {
    const was = report.current;
    was.live = true;
    // A row that leaves stops counting: a later row with its key reads its own prop.
    return () => {
      was.live = false;
      was.shown = undefined;
      onShown?.(set, undefined);
      setRowShown(rowKey, undefined);
    };
  }, [onShown, set, rowKey, setRowShown]);
  const propLogged = row.logged !== null;
  useLayoutEffect(() => {
    const was = report.current;
    if (!was.live) return;
    // Not reported yet, the card and the count read the row's prop.
    if ((was.shown ?? propLogged) === showsLogged) return;
    was.shown = showsLogged;
    onShown?.(set, showsLogged);
    setRowShown(rowKey, showsLogged);
  });

  /**
   * A ✓ or an un-tick begins: the row, its set card and its workout's count change in this one
   * batch, and so does the in-flight write, so the workout's heading never reads "Done ✓" for a
   * commit while the save that made it done is still going (PERF-3 1b, decided 1). The effect below
   * clears it when the write settles.
   */
  function start(next: Pending & { write: 'tick' | 'untick' }) {
    setPending(next);
    // A write a kept tap follows says nothing: this write's own answer will (one sentence when quiet).
    setToSay(null);
    setRowPending(rowKey, next.write);
    reportShown(next.write === 'tick');
  }

  const { canWrite, canLog } = rowAccess(day.readOnly, workout, item);
  const hasField = canLog && fieldsOf(item).length > 0;
  /** A read-only day shows no message: there is nothing left to retry. */
  const shownError = canWrite ? error : null;
  const notSaved = shownError?.counts === true;

  const { setRowStored } = day;
  useLayoutEffect(() => {
    if (stored) setRowStored(rowKey);
  }, [stored, rowKey, setRowStored]);

  // 12c-iii: any message on the row (a refused un-tick's Reload, a failed ✓) keeps its workout from
  // offering "Collapse": nothing failed is ever behind a line.
  const { setRowBusy } = day;
  const hasMessage = shownError !== null;
  useEffect(() => {
    if (!hasMessage) return;
    setRowBusy(rowKey, true);
    return () => setRowBusy(rowKey, false);
  }, [hasMessage, rowKey, setRowBusy]);

  // The workout's "N not saved" counts this row while its ✓ has failed, and stops when the row
  // succeeds, is reloaded, goes read-only or leaves the page.
  const { setRowFailed } = day;
  useEffect(() => {
    if (!notSaved) return;
    setRowFailed(rowKey, true);
    return () => setRowFailed(rowKey, false);
  }, [notSaved, rowKey, setRowFailed]);

  // A write in flight warns before the page is left (FAM-1 12c, maintainer 2026-11-17): Server
  // Actions are sent one at a time, so ✓s tapped in a burst wait their turn and would be lost.
  // A ✓ or un-tick also holds its workout's "Done ✓" (PERF-3 1b); `start` reports it in the tap's
  // batch, and this effect is what clears it. A kept tap counts too (PERF-3 PR 3) with nothing
  // added here: when a save lands with a tap kept, this effect's cleanup and the kept tap's `start`
  // run in one flush of effects, so the day never sees the row out of flight between them
  // (`kept-tap.test.tsx`: "Done ✓" and the leave warning hold until the row is quiet).
  const inFlight = pending?.write ?? null;
  useEffect(() => {
    if (!inFlight) return;
    setRowPending(rowKey, inFlight);
    return () => setRowPending(rowKey, null);
  }, [inFlight, rowKey, setRowPending]);

  /** Typing over a refused number clears the refusal: the field is being fixed. */
  function setText(field: RowField, next: string) {
    setTextState((was) => ({ ...was, [field]: next }));
    // A number typed now is in the item's unit as it is now.
    if (field === 'quantity') setFilledUnit(null);
    if (error?.invalid) setError(null);
  }

  function showError(next: RowError) {
    setError(next);
    // The refusal is what is said; a landed write's sentence waiting for the row to go quiet is not.
    setToSay(null);
    day.announce(DAY_COPY.announce.failed(rowName(item, row), next.message));
  }

  /**
   * A Change (13b-ii): sends the row's new numbers for the stored entry and answers with the result,
   * so `use-change.ts` says what happened. `closed_day` turns the page read-only here, as for a ✓.
   *
   * It carries the numbers the row shows (`seenValues`), so another phone's newer ones are not written
   * over: the answer is then `applied: false` with those. 🔴 **Not over this phone's own lost answer:**
   * a person who typed 32, was told "Couldn't save" though it was saved, and corrects it to 35 would be
   * refused by their own 32. So a refusal that comes back with numbers this row sent and never heard
   * about is sent once more, from those.
   */
  async function amend(values: RowValues): Promise<RowResult> {
    const target = entry;
    const write = day.actions.amendRow;
    if (!target || !write || busy) return RETRY;
    setPending({ write: 'amend', values });
    const { entryPublicId } = target;
    const send = (seenValues: RowValues) =>
      settle(() =>
        write({ profilePublicId: day.profilePublicId, entryPublicId, values, seenValues }),
      );
    const before = unanswered.current;
    const lost =
      before?.entryPublicId === entryPublicId && sameRowValues(before.shown, target.values)
        ? before.values
        : [];
    // What the store was seen to hold: what the row shows, then what a refusal says.
    let shown = target.values;
    let result = await send(shown);
    if (result.ok && result.applied === false) {
      const { values: stored } = result;
      if (lost.some((sent) => sameRowValues(sent, stored))) {
        shown = stored;
        result = await send(shown);
      }
    }
    if (result.ok) unanswered.current = null;
    else if (result.reason === ROW_REFUSAL.retry) {
      unanswered.current = { entryPublicId, shown, values: [...lost, values] };
    }
    setPending(null);
    if (result.ok) {
      changeLanded.current = performance.now();
      setOverride({
        kind: 'amended',
        entryPublicId: result.entryPublicId,
        values: result.values,
        // A Change over a Change carries the earlier one's lagging values too (A → B → C).
        lagging: [
          ...(fromPlan ? [fromPlan.values] : []),
          target.values,
          // The refusal refreshed the page to these before the second send replaced them.
          shown,
          ...(override?.kind === 'amended' ? override.lagging : []),
        ],
        planShown: fromPlan?.entryPublicId === target.entryPublicId,
        // An amend sends every number: reps sent as they were keep their origin (`rowOrigins`).
        copiedFrom: result.values.reps === target.values.reps ? settledCopiedFrom : null,
      });
      setError(null);
    } else if (result.reason === ROW_REFUSAL.closed_day) {
      closeDay();
    }
    return result;
  }

  /**
   * A `closed_day` from any write: the page turns read-only, the row's message goes, and the page's
   * data is fetched again. A retried ✓ whose first answer was lost meets the window before the
   * replay, so after midnight the row may be saved yet shown empty; the fresh data shows what was
   * stored (UX panel, 12b).
   */
  function closeDay() {
    setError(null);
    day.closeDay();
    day.reload();
  }

  function fail(reason: RowRefusal, write: RowWriteKind) {
    // A refused ✓ puts the row back unticked, and its card with it. A refused un-tick's "logged
    // again" is left to the layout effect, so it lands in the same render as the row's message
    // (`SetRow` reports that from a layout effect too): reported here, it would tint the card for
    // one commit with the message on screen (day-page.md invariant 26).
    if (write === 'tick') reportShown(false);
    if (write === 'tick' && !NOTHING_STORED[reason]) setUnsure(true);
    // A tap kept behind a refused save is dropped, never sent (PERF-3 PR 3, U5, review P1-1 and
    // P2-1). The row then shows what that tap asked for, so it does not count as "not saved" and
    // does not ask to try again, which would log what the person had just undone; a save whose
    // answer was lost says it could not be confirmed and offers Reload. The page is never reloaded
    // for them: offline, a refresh becomes a browser navigation and loses every row's typing.
    const dropped = keptNow.current !== null;
    keep(null);
    if (reason === ROW_REFUSAL.closed_day) return closeDay();
    const shown = refusalShown(reason, write, dropped);
    refused.current = { reason, write, shown };
    // Said by the quiet-row effect, not here: a tap can still land after this answer and before
    // its render, and `send` then recasts the message. Said here, "Couldn't save. Try again." would
    // reach the live region before the recast, and a screen reader would read the instruction the
    // dropped tap's refusal never gives (invariant 22).
    setError(shown);
    setToSay({ text: DAY_COPY.announce.failed(rowName(item, row), shown.message) });
  }

  /**
   * A refusal as the row shows it. `dropped`: a tap was kept behind the refused write, so the row
   * already shows what the person last asked for; it does not count as "not saved", never says
   * "try again", says "Couldn't confirm this saved." when the answer was lost, and offers Reload
   * (day-page.md invariant 22). One rule for `fail` and for a tap that lands after the refusal's
   * answer but before its render (`send`).
   */
  function refusalShown(reason: RowRefusal, write: RowWriteKind, dropped: boolean): RowError {
    const copy = refusalCopy(reason, write);
    const unconfirmed =
      dropped && (reason === ROW_REFUSAL.retry || reason === ROW_REFUSAL.own_hidden);
    return {
      message: unconfirmed ? DAY_COPY.notConfirmed : copy.message,
      reload: dropped || copy.reload,
      counts: !dropped && write === 'tick',
      invalid: false,
    };
  }
  /** The last refusal `fail` showed, so a tap landing just after it can recast it (`send`). */
  const refused = useRef<{ reason: RowRefusal; write: RowWriteKind; shown: RowError } | null>(null);

  /** Said by the effect below once the row is quiet: a write a kept tap follows says nothing. */
  function succeed(next: Override, message: string) {
    setOverride(next);
    setError(null);
    setToSay({ text: message });
  }

  /** What a ✓ or re-tick stored, held until the page's data shows it. */
  function storedFrom(result: RowResult & { ok: true }, copiedFrom: number | null): Override {
    return {
      kind: 'logged',
      entryPublicId: result.entryPublicId,
      values: result.values,
      planValues: fromPlan?.values ?? null,
      copiedFrom,
    };
  }

  /**
   * A new ✓. `copiedFrom`: the set its reps will say they came from (`readTyped`); `copying`: they
   * are a copy of it, nothing typed, so the sentence says so (L4: "copied from set n" only then).
   */
  async function log(
    values: RowValues,
    shown: RowValues,
    copiedFrom: number | null,
    copying = false,
  ) {
    if (!workout.workoutPublicId || !item.prescriptionPublicId) return;
    const clientId = attempt && sameRowValues(attempt.values, values) ? attempt.clientId : newId();
    setAttempt({ clientId, values });
    start({ write: 'tick', shown, copiedFrom });
    const result = await settle(() =>
      day.actions.logRow({
        clientId,
        profilePublicId: day.profilePublicId,
        day: day.day,
        workoutPublicId: workout.workoutPublicId!,
        prescriptionPublicId: item.prescriptionPublicId!,
        set: row.set,
        values,
      }),
    );
    setPending(null);
    if (result.ok) {
      setAttempt(null);
      setTextState(EMPTY_TEXT);
      // Stored reps other than the predicted ones did not come from the predicted set: the row
      // claims no source until the page's data says one (L4; `rowResultSchema` carries no origins).
      const from = result.values.reps === shown.reps ? copiedFrom : null;
      succeed(
        storedFrom(result, from),
        copying && from !== null
          ? DAY_COPY.announce.loggedCopied(rowName(item, row), from)
          : DAY_COPY.announce.logged(rowName(item, row)),
      );
      return;
    }
    // A `clientId` refused as `own_hidden` is not sent again: the next try mints a new one.
    if (result.reason === ROW_REFUSAL.own_hidden) setAttempt(null);
    fail(result.reason, 'tick');
  }

  async function retick(token: Override & { kind: 'unticked' }, hiddenAt: string) {
    start({ write: 'tick', shown: token.values, copiedFrom: token.copiedFrom });
    const result = await settle(() =>
      day.actions.retickRow({
        profilePublicId: day.profilePublicId,
        day: day.day,
        entryPublicId: token.entryPublicId,
        hiddenAt,
      }),
    );
    setPending(null);
    if (result.ok) {
      setTextState(EMPTY_TEXT);
      succeed(storedFrom(result, token.copiedFrom), DAY_COPY.announce.logged(rowName(item, row)));
      return;
    }
    // The token is gone (a reload would show the row empty): log it as a new ✓ instead. Its numbers
    // are sent as they were held, so the writer keeps their origins, a copy's set included.
    if (result.reason === ROW_REFUSAL.not_found && canLog) {
      await log(token.values, token.values, token.copiedFrom);
      return;
    }
    fail(result.reason, 'tick');
  }

  async function untick(entry: Logged, copiedFrom: number | null) {
    start({ write: 'untick', values: entry.values });
    const result = await settle(() =>
      day.actions.untickRow({
        profilePublicId: day.profilePublicId,
        day: day.day,
        entryPublicId: entry.entryPublicId,
      }),
    );
    setPending(null);
    if (result.ok) {
      const kept = textOf(item, result.values);
      setTextState(kept);
      setFilledUnit(kept.quantity === '' ? null : item.unit);
      setAttempt(null);
      succeed(
        {
          kind: 'unticked',
          entryPublicId: result.entryPublicId,
          values: result.values,
          hiddenAt: result.hiddenAt ?? null,
          sawEntry: fromPlan?.entryPublicId === result.entryPublicId,
          sawEmpty: false,
          copiedFrom,
        },
        DAY_COPY.announce.unticked(rowName(item, row)),
      );
      return;
    }
    fail(result.reason, 'untick');
  }

  /**
   * H9 (12d-ii): the load this visit un-ticked, when it was logged in another unit than the item's
   * now ("25 lb"). Such a load is never filled from the prescription: it must be typed again.
   */
  // What is stored, not what is shown: a kept ✓ shows the row logged before its write is sent, and
  // the H9 guard must still hold for that write (review P2-2).
  const retypeFrom = !saved && unticked ? otherUnitLoad(item, unticked.values) : null;
  /**
   * 12d-iii (D44): the row holds a quantity logged in another unit than the item's now, logged or
   * un-ticked this visit, so its line can say why the load is text (`OtherUnitLine`). Kept while an
   * un-tick is in flight, so the line does not leave and come back under a thumb.
   *
   * `unticked`: the row was un-ticked this visit and has a field. `was` is what it held, in words
   * ("27.5 pounds"), since the field no longer shows it; `canPutBack` holds only while nothing was
   * typed over it, when the ✓ re-ticks the entry as logged (`press`). 🔴 No conversion is ever
   * asked for (plan U1.2): typing a kg load is left to whoever knows it, and H9 guards the field.
   * Hidden while H9's refused ✓ shows (`otherUnit` on the error): that message names both units.
   */
  /**
   * What the read says this set held before an un-tick on an earlier visit (L1-1), while nothing
   * this visit has written the row. Read only to name a load in another unit that the fields leave
   * out (#962 E2), never to fill a field or to decide a write.
   */
  // Not on a read-only row (a day that locked this visit): it shows no message (invariant 12).
  const readHeld =
    hasField && !fromPlan && override === null ? (row.unticked?.values ?? null) : null;
  const held = logged ?? (busy ? through : (unticked?.values ?? readHeld));
  const heldUnit = held ? otherUnitOf(item, held) : null;
  const heldQuantity = held && heldUnit ? slotQuantity(item, held.quantities) : undefined;
  /** What the row held, in words ("27.5 pounds"): the line's, and a refused ✓'s (H9). */
  const heldWas = heldQuantity ? spokenValues({ quantities: [heldQuantity] }) : null;
  const target = targetQuantity(item);
  /** The prescription's load in words ("12.5 kilograms"), for the line after a reload (E2). */
  const prescribedLoad = target ? spokenValues({ quantities: [target] }) : null;
  const otherUnit =
    heldUnit !== null && heldWas !== null && item.unit && !shownError?.otherUnit
      ? {
          from: heldUnit,
          to: item.unit,
          // An earlier visit's un-tick says what it held too, never "Tap ✓ to put it back": after a
          // reload the ✓ is a new one, and stores the prescription's load in the item's unit (E2).
          unticked:
            logged === null && (unticked || readHeld) && hasField
              ? {
                  was: heldWas,
                  canPutBack: unticked ? sameText(text, textOf(item, unticked.values)) : false,
                  // What the ✓ stores: an empty load field's is the prescription's (E2), a typed
                  // one is what was typed (lane/day-page/held-unit-after-reload).
                  logs: unticked
                    ? null
                    : text.quantity.trim() === ''
                      ? prescribedLoad
                      : DAY_COPY.typedLoad,
                }
              : null,
        }
      : null;

  /**
   * A tap on the ✓ (or Enter in the row's last field). A tap within `TICK_DOUBLE_TAP_MS` of the one
   * accepted before it is a double tap and is ignored, whether or not that one's save has landed,
   * so a fast double tap never un-logs a set (decided 2; "Always, as decided", maintainer,
   * 2026-11-30). While the row is quiet a tap is sent at once. During a ✓ or un-tick it is kept
   * (PERF-3 PR 3): one slot, so a second tap that undoes it clears it. During a Change's save it is
   * dropped, keyboard included. `at` is the tap's own `event.timeStamp` (a stamp from before the
   * last accepted one, which a browser never sends, is never a double tap).
   *
   * **L6's grace** (Beta 1 spec § Delta 1; chunk 3a L1-5): a tap on a logged set less than
   * `LATE_GRACE_MS` after its Change landed confirms what the Change saved and does nothing else:
   * typing a number into a logged set, then its ✓, is one gesture, and must not un-tick it. It is
   * judged after the double-tap window and counts as the last tap, so a tap just after it is a double
   * tap, not an un-tick. A tap stamped before the landing (it was made while the Change saved) is
   * inside the grace too, by the same 700 ms: a stamp further back is not a tap on this Change
   * (correctness review of L1-5, P2-3). Nothing is said: the row has not changed.
   */
  async function press(at: number) {
    if (!canWrite) return;
    if (at < earlyUntil.current) return;
    if (pending?.write === 'amend') return;
    const since = at - lastTap.current;
    if (since >= 0 && since < TICK_DOUBLE_TAP_MS) return;
    lastTap.current = at;
    const sinceChange = at - changeLanded.current;
    if (logged !== null && !busy && Math.abs(sinceChange) < LATE_GRACE_MS) {
      changeLanded.current = Number.NEGATIVE_INFINITY;
      return;
    }
    if (busy) {
      // 🔴 The last tap wins. The SLOT is read as it is now (`keptNow`): after the effect has sent
      // a kept tap and before the next render, the closure still shows that tap kept, and a tap
      // then must keep a new one behind the write in flight, not clear one that is gone (#845,
      // P-e). What the tap TOGGLES is what is on screen, this committed render's `logged`: never
      // `report`, which `fail` moves before the commit, so a tap on a ✓ still shown ticked after
      // its save was refused would ask for it logged and send it again (#845, F1).
      const shownNow = logged !== null;
      keep(keptNow.current ? null : { want: shownNow ? 'unlogged' : 'logged' });
      // Every tap flips the ✓ at once: the card and the count in the same batch (day-page.md 26).
      reportShown(!shownNow);
      return;
    }
    return send();
  }

  /**
   * The row has taken over a ✓ tapped before the page's scripts arrived (`use-early-input.ts`), and
   * `pressEarly` will send it. 🔴 From here `press` ignores every tap made earlier and delivered
   * later, while hydration held the browser up: an impatient repeat of the same tap, which would
   * un-tick the set, or the very tap that made React hydrate the row, which is sent in its turn.
   */
  function holdEarly() {
    earlyUntil.current = performance.now();
  }

  /** Sends that ✓, unless a tap made since has pressed the row already. */
  function pressEarly() {
    if (logged !== null || busy) return;
    holdEarly();
    return press(earlyUntil.current);
  }

  const sendKeptTap = useEffectEvent((kept: KeptTap) => send(kept));
  const say = useEffectEvent((text: string) => day.announce(text));
  /** The last sentence said, so each is said once. */
  const said = useRef<{ text: string } | null>(null);
  // A write a kept tap follows says nothing: the next write's `start` drops its sentence. When the
  // kept tap sends nothing, the sentence is still said once the row is quiet.
  useEffect(() => {
    if (pending) return;
    if (keptTap) {
      // 🔴 The kept tap as it is NOW (`keptNow`), not as this render committed it: a tap that
      // cancels it can land between the save's commit and this effect, and the cancelled tap,
      // a re-tick of the old load among them, must not be sent (#845 review, RACE2).
      if (keptNow.current) void sendKeptTap(keptNow.current);
      return;
    }
    if (toSay === null || said.current === toSay) return;
    said.current = toSay;
    say(toSay.text);
  }, [pending, keptTap, toSay]);

  /**
   * The write a tap makes, read from the row as it is now. It takes the kept tap's slot, if any, in
   * the same batch as the write it starts (or the refusal it shows), so the slot is never sent twice.
   *
   * `kept`: the tap kept behind a save that has landed, sent from the effect above and so from this
   * render's state, never from the settling closure, so a ✓ after an un-tick re-ticks only when the
   * row still holds what the un-tick left (invariant 11). A row that already shows what it asked for
   * (another phone wrote it, review P1-2) sends nothing and says what it shows.
   */
  async function send(kept?: KeptTap) {
    keep(null);
    if (kept && (saved !== null) === (kept.want === 'logged')) {
      // A tap that landed after a refusal's answer and before its render (#845, P1-1): `fail` could
      // not see it, so the row shows a plain failure for a state the person has just asked for.
      // It is recast as a dropped tap's refusal. Nothing has been said yet (`fail` leaves its
      // sentence to the quiet-row effect, which waited for this tap), so the row says one
      // sentence: the recast's when its message differs (a `retry` or `own_hidden` becomes "Couldn't
      // confirm this saved."), else the refusal's own, still waiting in `toSay`.
      // The identity check is `fail`'s own object: no path reaches here with another message in
      // `error` today, and a Change's or H9's message (a new object) is never recast.
      const last = refused.current;
      if (error !== null && last !== null && error === last.shown) {
        const recast = refusalShown(last.reason, last.write, true);
        setError(recast);
        if (recast.message !== last.shown.message) {
          setToSay({ text: DAY_COPY.announce.failed(rowName(item, row), recast.message) });
        }
        return;
      }
      // Otherwise what the row shows now, said once: never over another message the row shows,
      // and never on a day that has locked (`closed_day` already said what happened, P2-1).
      if (!error && canWrite) {
        setToSay({
          text: (saved ? DAY_COPY.announce.logged : DAY_COPY.announce.unticked)(rowName(item, row)),
        });
      }
      return;
    }
    if (!canWrite) return;
    if (settled) return untick(settled, settledCopiedFrom);

    if (unticked?.hiddenAt) {
      // Re-tick when nothing new was typed: no field (a Check, a removed prescription), the field
      // untouched since the un-tick, or the same number typed again in the same unit.
      const left = textOf(item, unticked.values);
      const untouched = !hasField || sameText(text, left);
      const read = hasField ? readTyped(item, text, { copy }) : null;
      const same = read?.ok && !read.empty && sameRowValues(read.values, unticked.values);
      if (untouched || same) return retick(unticked, unticked.hiddenAt);
    }
    if (!canLog) return;
    // H9 (12d-ii): a row un-ticked this visit whose load was logged in another unit is never
    // filled from the prescription: the load must be typed.
    // What an un-ticked set held, origins included, so a reps sent unchanged keeps a held copy's
    // set (L5): this visit's un-tick, or the read's after a reload (L1-1).
    const held: HeldRow | undefined = unticked
      ? {
          values: unticked.values,
          ...(unticked.copiedFrom === null
            ? {}
            : {
                origins: {
                  quantities: [],
                  reps: { origin: VALUE_ORIGIN.copied, set: unticked.copiedFrom },
                },
              }),
        }
      : !fromPlan && override === null
        ? row.unticked
        : undefined;
    const read = readTyped(item, text, { fillQuantity: retypeFrom === null, copy, held });
    if (!read.ok) {
      showError({
        // Named with both units, so nobody types the old unit's number into the new unit's field.
        message:
          read.problem === 'other_unit' && heldWas !== null && item.unit
            ? DAY_COPY.retypeLoad(heldWas, unitSpoken(item.unit))
            : TYPED_PROBLEM_COPY[read.problem],
        reload: false,
        counts: false,
        invalid: true,
        field: read.field,
        ...(read.problem === 'other_unit' ? { otherUnit: true as const } : {}),
      });
      return;
    }
    // The un-tick token stays until this ✓ succeeds, so a failed one can still be re-ticked.
    await log(read.values, read.shown, read.copiedFrom, text.reps.trim() === '');
  }

  return {
    /** This row's key in the screen's sets (failures, writes in flight, busy). */
    rowKey,
    text,
    setText,
    /** The load must be typed (H9): its field shows no prescription to fill from. */
    mustTypeLoad: retypeFrom !== null,
    otherUnit,
    error: shownError,
    logged,
    /**
     * What the writer holds once the write in flight (a ✓, an un-tick or a Change) lands, a tap kept
     * behind it aside: Server
     * Actions run one at a time, in the order sent, and a kept tap is sent only after the answer,
     * so a later set's ✓ copies from this, not from what a kept tap shows (L4).
     */
    saved: pending?.write === 'amend' ? pending.values : saved,
    /** The set the reps shown logged were copied from (L4), for the logged cell's "as set n". */
    copiedFrom,
    /** What an empty reps field copies (L4): its placeholder and hint. */
    copy,
    /**
     * Shown as muted text, not logged: an un-ticked row with no field (a Check, a removed
     * prescription), and any row not yet quiet (PERF-3 PR 3), so its field comes back once, filled.
     */
    kept: logged ? null : busy ? through : !hasField && unticked ? unticked.values : null,
    /** Not quiet: a write in flight or a tap kept behind one (the dashed ✓, "Saving…"). */
    pending: busy,
    /**
     * L7: nothing of this row is or may be stored, and nothing is in flight or kept: a set added
     * this visit and never logged, which its set table may offer to remove.
     */
    removable: !stored && !unsure && !busy && logged === null,
    /** The row holds a stored entry, or has this visit (latched): never "an added set not ticked". */
    stored,
    /**
     * Not logged, and the fields hold something other than what the un-tick left: "Collapse" must
     * not hide it (invariant 24). It errs towards holding: one field of two cleared counts, and so
     * does the old number left in the field when another phone re-ticked and un-ticked the set after
     * this one did (the un-tick token is gone). Fields all empty never count.
     */
    typedOver:
      logged === null &&
      hasField &&
      !sameText(text, EMPTY_TEXT) &&
      !sameText(text, unticked ? textOf(item, unticked.values) : EMPTY_TEXT),
    /** A Change is saving: the one write whose ✓ is `aria-disabled` (a tap then is dropped). */
    amending: pending?.write === 'amend',
    /** The stored entry, for Change; `null` while a ✓ or un-tick is in flight. */
    entry,
    amend,
    /** A message from a Change (13b-ii), shown in the row's message slot. */
    showError,
    clearError: () => setError(null),
    canWrite,
    hasField,
    press,
    holdEarly,
    pressEarly,
    /** Reload clears this row's message: the page's data is about to say what is true. */
    reload: () => {
      setError(null);
      day.reload();
    },
  };
}
