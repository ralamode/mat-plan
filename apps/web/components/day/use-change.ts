'use client';

import {
  ROW_REFUSAL,
  type DayItem,
  type DayRow,
  type RowRefusal,
  type RowValues,
  sameRowValues,
} from '@mat-plan/shared';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { isNowhere } from '@/lib/a11y/focus-handoff';

import { useDay } from './day-context';
import { DAY_COPY, refusalCopy } from './day-copy';
import {
  changeableFields,
  changedText,
  EMPTY_TEXT,
  fieldValueText,
  readAmend,
  spokenValues,
  textOf,
  valuesText,
  type KeptField,
  type RowField,
  type RowText,
} from './row-values';
import { rowName, type useRow } from './use-row';

/**
 * **Change** (FAM-1 step 13b-ii): a logged row's numbers, edited in place (plan D20, §8).
 *
 * The maintainer's guards (2026-11-16): focus selects the whole number, Escape reverts, and a
 * visible "Changed 30 → 35 · Undo" follows a save. Undo returns the numbers from **before the first
 * Change this visit**, so a typo between two changes is never what comes back. Phones have no
 * Escape, so while a number differs from the stored one the row says "Not saved yet. Was 30 lb."
 * with a ✕ (cancel) under the ✓, and the ✓ looks un-ticked until the Change is sent (`unsaved`).
 *
 * **When a Change is sent: when focus leaves the row from any of its controls** (for anywhere
 * outside both of its table rows), on Enter in its last field, or on its ✓; one amend per row, so
 * a load and reps changed together are one write. Never when the window loses focus (a kid
 * checking a timer would save the half-typed number). "Any of its controls" (13b-ii said "one of
 * its fields") and the ✕ press rule below (`noteCancel`) are the maintainer's (FAM-1 D43, 2026-11-18).
 *
 * 🔴 **Safari does not focus a tapped button**, so a field's blur (with no `relatedTarget`) arrives
 * before the button's click. Two buttons in the row are pressed during an edit, and each notes its
 * press on pointer-down, before that blur:
 * - **the ✓** never un-ticks a row whose press began during an edit: the blur has already sent,
 *   reverted or found nothing to send, so the click would read a clean row. A click that began in an
 *   edit saves the change if there is still one, and otherwise does nothing.
 * - **the ✕ (cancel)** stops the blur from sending the number it is about to throw away.
 * Only a logged row can be in an edit: an unlogged row's ✓ is a ✓ (`editable` gates both notes).
 *
 * **What is typed** is only the fields touched: the others read the stored numbers at the moment of
 * sending, so a number another phone changed meanwhile is never sent back by this one. **A field
 * that keeps its number** (blank, not a number, out of range) keeps its own logged number while the
 * row's other fields are still sent (`readAmend`), and the line says so.
 */

type Line =
  | { kind: 'changed'; from: RowValues; to: RowValues; kept: string | null }
  | { kind: 'back'; to: RowValues; kept: string | null }
  | { kind: 'kept'; text: string }
  /** Another phone had changed the row, so this Change or Undo was not saved. `to`: what is stored. */
  | { kind: 'stale'; to: RowValues };

type Row = ReturnType<typeof useRow>;

/** The attribute that marks a row's elements (both table rows of a set), so focus can tell it left. */
export const ROW_ID_ATTR = 'data-row-id';
export const rowIdProps = (rowId: string) => ({ [ROW_ID_ATTR]: rowId });

/**
 * How long after a ✕ press is released the click that cancels may still arrive. iOS sends its click
 * after the compat mouse events and decides itself whether the tap hit the ✕ (tap slop, touch
 * adjustment), so the release point says nothing; only a click that does not come calls the press
 * off. Long enough for that click on a phone, short next to a person's next tap.
 */
const CANCEL_CLICK_GRACE_MS = 400;
/** More than this is the ✕ moving; less is its own pressed look (`active:translate-y-px`). */
const MOVED_PX = 2;
/** How far outside the ✕ a finger may lift and still have meant it: about a phone's own tap slop. */
const LIFT_SLOP_PX = 16;

/** What a row's status line shows. Held as it was while the ✕ is pressed (`noteCancel`). */
export type StatusLine = {
  error: { message: string; reload: boolean } | null;
  /** The Change's line, when there is no error. */
  text: string | null;
  /** The text is "Not saved yet": a screen reader is also told the ✓ saves it. */
  unsaved: boolean;
  retry: boolean;
  undo: boolean;
  cancel: boolean;
};

/**
 * A row's container props for Change: its id, and the row-level Escape and blur (`onRowKeyDown`,
 * `onRowBlur`). One helper for a single row's `<div>`, below the name (which takes focus), and
 * both `<tr>`s of a set row, which share the id.
 */
export function changeRowProps(
  rowId: string,
  change: Pick<RowChange, 'onRowKeyDown' | 'onRowBlur'>,
) {
  return { ...rowIdProps(rowId), onKeyDown: change.onRowKeyDown, onBlur: change.onRowBlur };
}
/** Whether `el` is in this row: a single row's `<div>`, or a set's own `<tr>` or its status line's. */
export const inRow = (el: Element, rowId: string) =>
  el.closest(`[${ROW_ID_ATTR}="${rowId}"]`) !== null;

function keptText(item: DayItem, logged: RowValues, kept: KeptField[]): string | null {
  if (kept.length === 0) return null;
  return kept
    .map(({ field, problem, typed }) => {
      const was = fieldValueText(item, logged, field);
      return problem === 'out_of_range'
        ? DAY_COPY.change.kept.out_of_range(was, typed)
        : DAY_COPY.change.kept[problem](was);
    })
    .join(' ');
}

export function useChange(
  r: Row,
  item: DayItem,
  row: DayRow,
  rowId: string,
  /** The row's ✓: where Escape from a button the revert removes sends focus. */
  tickRef: React.RefObject<HTMLButtonElement | null>,
) {
  const day = useDay();
  const entry = r.entry;
  const name = rowName(item, row);
  /** The fields a Change may edit: all, the reps only (a load logged in another unit), or none. */
  const fields =
    r.canWrite &&
    day.actions.amendRow !== undefined &&
    item.prescriptionPublicId !== null &&
    entry !== null
      ? changeableFields(item, entry.values)
      : [];
  const editable = fields.length > 0;

  /** The fields typed in, and only those. */
  const [draft, setDraft] = useState<Partial<RowText> | null>(null);
  /** The numbers before the first Change this visit: what Undo returns. */
  const [baseline, setBaseline] = useState<RowValues | null>(null);
  const [line, setLine] = useState<Line | null>(null);
  /** Whether the ✓'s current press began while an edit was open (see the header). */
  const pressBeganInEdit = useRef(false);
  /** Whether the ✕'s press has begun, so the field's blur does not send what it cancels. */
  const cancelling = useRef(false);
  /** The status line as it was when the ✕ was pressed, until that press ends. */
  const [held, setHeld] = useState<StatusLine | null>(null);
  /** Ends the ✕'s press watch (`noteCancel`): removes its window listeners. */
  const endPressWatch = useRef<(() => void) | null>(null);
  function stopPressWatch() {
    if (!endPressWatch.current) return;
    endPressWatch.current();
    setHeld(null);
    endPressWatch.current = null;
  }
  useEffect(() => stopPressWatch, []);

  // A different entry (an un-tick, a new ✓, a reload that changed the row) ends this visit's Change.
  const entryId = entry?.entryPublicId ?? null;
  const [seenEntry, setSeenEntry] = useState(entryId);
  if (entryId !== seenEntry) {
    setSeenEntry(entryId);
    setDraft(null);
    setBaseline(null);
    setLine(null);
  }
  // Another phone's Change to this entry (the same entry, new numbers): a drafted field that
  // equalled what was stored was not an edit, so it is dropped, field by field, never turned into
  // one that a blur would send over that phone's number ("Not saved yet. Was 35 lb" for a "30" nobody
  // meant). A field really typed stays. Same entry only: a new one already dropped the draft above.
  // (12c-iii follow-up; the phantom predates the fold, #462.)
  const values = entry?.values ?? null;
  const [lastValues, setLastValues] = useState(values);
  // What another phone's change does to a row this one was changing, said by the page's announcer
  // (never by the line: it is not a live region). Set here, during render; said by the effect below.
  const [elsewhere, setElsewhere] = useState<{ text: string } | null>(null);
  // This phone's own write, from the call until its draft is cleared: the answer lands (the row's
  // values move) one render before `setDraft(null)`, and is never another phone's change.
  const [saving, setSaving] = useState(false);
  if (values !== lastValues) {
    setLastValues(values);
    if (
      entryId === seenEntry &&
      draft !== null &&
      lastValues &&
      values &&
      !sameRowValues(values, lastValues)
    ) {
      // A failed save's "Couldn’t save. Still 27.5 lb" names what is no longer stored: it gives way
      // to the draft's own "Not saved yet. Was 35 lb". Only a failed save (`counts`): a Reload notice
      // leaves no draft, and a failed Undo's draft (typed back) is no edit, so it is dropped below
      // and the line block clears its message.
      if (r.error?.write === 'amend' && r.error.counts) r.clearError();
      const was = textOf(item, lastValues);
      const drafted = Object.keys(draft) as RowField[];
      const typed = drafted.filter((f) => draft[f] !== was[f]);
      // Said only for a row that showed "Not saved yet" or "Couldn’t save" (a draft typed back is
      // silent), and never for this phone's own save (its answer is announced by `commit`).
      if (editable && typed.length > 0 && !r.pending && !saving) {
        const now = textOf(item, values);
        // Still typed: a field that still differs and can still be changed (a load whose unit moved
        // stops being a field, and its draft goes below). Else only what is stored is said, which is
        // true whether another phone wrote it or this one's own write landed with its answer lost.
        const stillTyped = typed.some((f) => fields.includes(f) && draft[f] !== now[f]);
        const to = spokenValues(values);
        setElsewhere({
          text: stillTyped
            ? DAY_COPY.announce.changedElsewhere(name, to)
            : DAY_COPY.announce.savedAs(name, to),
        });
      }
      if (typed.length === 0) setDraft(null);
      else if (typed.length < drafted.length) {
        setDraft(Object.fromEntries(typed.map((f) => [f, draft[f]])) as Partial<RowText>);
      }
    }
  }
  // A row that stops being changeable (the day closed), or whose typed field stops being one (its
  // item's unit changed under it, so the load is text now: 12d-iii), drops what was typed.
  if (draft !== null && (Object.keys(draft) as RowField[]).some((f) => !fields.includes(f))) {
    setDraft(null);
    if (r.error?.write === 'amend') r.clearError();
  }
  // Another phone's Change (or a reload) retires the line, its Undo and Undo's baseline: the row no
  // longer holds what the line says it changed to, and Undo would write over that phone's number.
  if (
    line !== null &&
    line.kind !== 'kept' &&
    entry !== null &&
    !r.pending &&
    !sameRowValues(entry.values, line.to)
  ) {
    setLine(null);
    setBaseline(null);
    if (r.error?.write === 'amend') r.clearError();
  }

  const clean = entry ? textOf(item, entry.values) : EMPTY_TEXT;
  const text: RowText = { ...clean, ...draft };
  const changedFields = (Object.keys(draft ?? {}) as RowField[]).filter(
    (field) => text[field] !== clean[field],
  );
  const dirty = editable && changedFields.length > 0;
  // Nothing typed differs from what is stored any more (the data caught up with a write whose
  // answer was lost): a failed save's "not saved" no longer says anything true.
  if (!dirty && r.error?.write === 'amend' && r.error.counts) r.clearError();
  const shownLine = editable && !dirty ? line : null;

  // Keyed on the sentence alone: `day` is not a dependency, so a re-render that hands down a new
  // context value (the announcement's own, say) never says it twice.
  const announceElsewhere = useEffectEvent((text: string) => day.announce(text, 'elsewhere'));
  useEffect(() => {
    if (elsewhere) announceElsewhere(elsewhere.text);
  }, [elsewhere]);

  // 12c-iii: a Change typed and not saved keeps its workout open ("Collapse" is not offered). Its
  // own key: the row's message reports under `rowKey`, and its cleanup must not end this one's.
  const { setRowBusy } = day;
  const changeKey = `${r.rowKey}/change`;
  useEffect(() => {
    if (!dirty) return;
    setRowBusy(changeKey, true);
    return () => setRowBusy(changeKey, false);
  }, [dirty, changeKey, setRowBusy]);

  function clearChangeError() {
    if (r.error?.write === 'amend') r.clearError();
  }

  function setText(field: RowField, next: string) {
    // From the draft as it is now: two fields typed before hydration are copied in at once.
    setDraft((was) => ({ ...was, [field]: next }));
    if (line?.kind === 'kept' || line?.kind === 'stale') setLine(null);
    // Typed back to what is stored: nothing is unsaved any more, so a failed save's message goes.
    const backToStored = (Object.keys({ ...draft, [field]: next }) as RowField[]).every(
      (f) => (f === field ? next : text[f]) === clean[f],
    );
    if (backToStored) clearChangeError();
  }

  function revert() {
    // A Change in flight cannot be called back: Escape then would say "cancelled" over a write
    // that still lands (the ✕ is invisible then, for the same reason). `amendInFlight` too: a ✕
    // clicked after the press watch's timer has sent, before the next render, reads `r.pending`
    // false and would say "cancelled" just before the save says "changed". Its press watch stays
    // set: `callOff` then finds the row saved or saving, or after a failed save sends it again only
    // if focus has left the row, as leaving it would.
    if (r.pending || amendInFlight.current) return;
    cancelling.current = false;
    // The ✕'s click (or Escape) is the cancel the press watch was waiting for.
    stopPressWatch();
    const was = dirty;
    setDraft(null);
    clearChangeError();
    if (line?.kind === 'kept') setLine(null);
    if (was) day.announce(DAY_COPY.announce.cancelled(name));
  }

  /**
   * A press on the ✕ that got no click because the ✕ moved under it: what the click would have done.
   * It comes up to a grace after the finger lifted, so focus moves only if it is still here or nowhere.
   */
  function cancelMissed() {
    if (r.pending || amendInFlight.current) return;
    const active = document.activeElement;
    if (dirty && (isNowhere(active, null) || (active && inRow(active, rowId)))) {
      tickRef.current?.focus({ preventScroll: true });
    }
    revert();
  }

  /** `save`: a Change that did not save counts as "not saved"; a failed Undo leaves nothing typed. */
  function refused(reason: RowRefusal, still: RowValues, kind: 'save' | 'undo') {
    if (reason === ROW_REFUSAL.closed_day) {
      setDraft(null);
      return;
    }
    const copy = refusalCopy(reason, 'amend');
    if (!copy.reload) {
      // The typed number stays, so the row can try again.
      const failed = kind === 'save' ? DAY_COPY.change.failed : DAY_COPY.change.undoFailed;
      r.showError({
        message: failed(valuesText(still)),
        reload: false,
        counts: kind === 'save',
        invalid: false,
        write: 'amend',
      });
      return;
    }
    // The page is out of date: the row shows what is stored, and offers Reload.
    setDraft(null);
    r.showError({
      message: copy.message,
      reload: true,
      counts: false,
      invalid: false,
      write: 'amend',
    });
  }

  /**
   * Another phone changed the row first: what is stored now stands, and the person decides. What was
   * typed is dropped, or leaving the row would send it over that number. A line, never `showError`: a
   * row's message keeps its workout from collapsing and outlives the next number typed.
   */
  function outOfDate(stored: RowValues) {
    setDraft(null);
    setBaseline(null);
    setLine({ kind: 'stale', to: stored });
    day.announce(DAY_COPY.announce.changedElsewhere(name, spokenValues(stored)));
  }

  /**
   * A Change or Undo this hook has sent and not yet had answered, as it is NOW. `r.pending` is the
   * last render's: the ✕'s press watch sends from a timer, outside React, so a ✓ handled before the
   * next render reads that render's row (changed, nothing in flight) and would send the same amend
   * again. Both go through `commit` (the watch through `latest`, the ✓ through `pressTick`), so the
   * check sits here, as the kept tap's does in `use-row.ts` (#845); `revert` reads it as well, so a
   * ✕ in the same gap does not say "cancelled" over the save. Cleared when the answer comes:
   * by then the render that showed the write in flight has committed (a round trip is far longer
   * than a render), so a handler from before the answer's render still reads `r.pending` true.
   * Undo takes the same check as a backstop: it is sent from a click, whose render comes before
   * the next click, so no real input reaches it twice. Not `r.amending`: that is the last render's.
   */
  const amendInFlight = useRef(false);
  async function sendAmend(values: RowValues) {
    amendInFlight.current = true;
    try {
      return await r.amend(values);
    } finally {
      amendInFlight.current = false;
    }
  }

  async function commit() {
    if (!dirty || !entry || r.pending || amendInFlight.current) return;
    const from = entry.values;
    const { send, kept } = readAmend(item, text, from, fields);
    const keptLine = keptText(item, from, kept);
    if (!send) {
      setDraft(null);
      clearChangeError();
      if (keptLine) {
        setLine({ kind: 'kept', text: keptLine });
        day.announce(DAY_COPY.announce.failed(name, keptLine));
      }
      return;
    }
    setSaving(true);
    const result = await sendAmend(send);
    // Cleared with the draft (same batch), never before it.
    setSaving(false);
    if (!result.ok) return refused(result.reason, from, 'save');
    if (result.applied === false) return outOfDate(result.values);
    setDraft(null);
    const base = baseline ?? from;
    setBaseline(base);
    const kept_ = keptLine ? ` ${keptLine}` : '';
    if (sameRowValues(base, result.values)) {
      setLine({ kind: 'back', to: result.values, kept: keptLine });
      day.announce(DAY_COPY.announce.changedBack(name, spokenValues(result.values)) + kept_);
    } else {
      setLine({ kind: 'changed', from: base, to: result.values, kept: keptLine });
      day.announce(
        DAY_COPY.announce.changed(name, spokenValues(base), spokenValues(result.values)) + kept_,
      );
    }
  }

  async function undo() {
    if (!baseline || !entry || r.pending || amendInFlight.current) return;
    const still = entry.values;
    setSaving(true);
    const result = await sendAmend(baseline);
    setSaving(false);
    if (!result.ok) return refused(result.reason, still, 'undo');
    if (result.applied === false) return outOfDate(result.values);
    setLine({ kind: 'back', to: result.values, kept: null });
    day.announce(DAY_COPY.announce.changedBack(name, spokenValues(result.values)));
  }

  /** A field of this row has focus and something was typed in it: an edit is open. */
  function typingInThisRow(): boolean {
    const active = document.activeElement;
    return draft !== null && active instanceof HTMLInputElement && inRow(active, rowId);
  }

  function lineText(shown: Line): string {
    if (shown.kind === 'kept') return shown.text;
    if (shown.kind === 'stale') return DAY_COPY.change.stale(valuesText(shown.to));
    const said =
      shown.kind === 'back'
        ? DAY_COPY.change.changedBack(valuesText(shown.to))
        : (({ from, to }) => DAY_COPY.change.changed(from, to))(
            changedText(item, shown.from, shown.to),
          );
    return shown.kept ? `${said}. ${shown.kept}` : said;
  }

  // What the ✕'s press watch reads when the press ends, after this render's closures are stale.
  const latest = useRef({ dirty, pending: r.pending, commit, cancelMissed });
  useEffect(() => {
    latest.current = { dirty, pending: r.pending, commit, cancelMissed };
  });

  /** Undo is offered while a Change's line holds, also beside a failed Undo's message. */
  const canUndo = editable && !dirty && line?.kind === 'changed';
  /** "Not saved yet. Was 30 lb.": the stored numbers, while the field holds others. */
  const was = dirty && entry ? DAY_COPY.change.notSaved(valuesText(entry.values)) : null;
  const liveStatus: StatusLine = {
    error: r.error && { message: r.error.message, reload: r.error.reload },
    text: was ?? (shownLine ? lineText(shownLine) : null),
    unsaved: was !== null,
    // A Change that failed to save, still typed: the row offers to try again.
    retry: dirty && r.error?.write === 'amend' && !r.error.reload,
    undo: canUndo,
    cancel: dirty,
  };

  return {
    /** The row's name (`Bench press set 1`): the announcer's, and the ✕'s. */
    name,
    editable,
    /** The fields shown as Change inputs; any other field stays text (12d-iii). */
    fields,
    text,
    dirty,
    /**
     * A number is typed over and not on its way: the ✓ looks un-ticked (invariant 16), so a filled ✓
     * never sits beside "Not saved yet". Not `dirty` alone: the draft is kept until a save's answer
     * (`saving`, cleared with it in one batch), and a save in flight is optimistic, as a first ✓ is,
     * so it fills at the tap and stays filled into the render that clears the draft.
     */
    unsaved: dirty && !saving,
    /** Whether this field holds a number other than the stored one: only it loses the logged look. */
    fieldDirty: (field: RowField) => dirty && changedFields.includes(field),
    /** What the line under the row says when it is not an error: the Change, Undo's, or a kept number. */
    line: shownLine ? { text: lineText(shownLine), canUndo: shownLine.kind === 'changed' } : null,
    was,
    /** What the row's status line shows: as it is now, or as it was when the ✕ was pressed. */
    status: held ?? liveStatus,
    /** The ✕ is pressed: the line holds still, and its other buttons do nothing. */
    holding: held !== null,
    pending: r.pending,
    /** The last change from another phone that was said here: a new object each time. */
    elsewhere,
    setText,
    revert,
    commit,
    undo,
    /** The ✓'s pointer-down: notes whether this press began during an edit of a logged row. */
    notePress() {
      pressBeganInEdit.current = editable && (dirty || r.pending || typingInThisRow());
    },
    /** A key on the ✓: a keyboard press reads the row as it is, not a pointer's note. */
    noteKey() {
      pressBeganInEdit.current = false;
    },
    /** A field took focus: no cancel is under way. */
    noteFocus() {
      cancelling.current = false;
      stopPressWatch();
    },
    /**
     * The ✕'s pointer-down: the blur that follows in Safari must not send what the ✕ discards. It
     * also watches how this press ends, once, by its `pointerId`:
     * - **released** (anywhere: where it lifts says nothing, since iOS targets its click itself):
     *   the ✕'s click, if it comes, cancels and ends the watch (`revert`). If none comes within
     *   `CANCEL_CLICK_GRACE_MS` (a press dragged off, a long press), the press is called off;
     * - **ended by a scroll** (`pointercancel`): no click will come, so it is called off at once.
     *
     * 🔴 **The ✕ stays under the finger** (maintainer, 2026-12-29: a cancelled change is never saved).
     * From here until the watch ends, the row's status line shows what it showed at pointer-down
     * (`status`), so a message another phone's change takes away cannot move the ✕, nor bring the
     * next set's ✓ under the finger. What is outside the line can still move it (a message in a row
     * above). Then a finger that lifted about where the ✕ was, or on it, meant it: no click is a
     * cancel, and a click that landed on whatever came there is stopped.
     *
     * Called off, the row is left as a tap outside would leave it: `cancelling` is cleared, so the
     * next time focus leaves the row the Change is sent; and if focus has already left (Safari with
     * a mouse blurs the field at pointer-down), it is sent now. Sending after a press that began on
     * Cancel is a new save, which the maintainer chose ("Save it", FAM-1 D43, 2026-11-18) over only
     * clearing `cancelling` (plan `fam-1-change-escape-and-drag-off.md`).
     */
    noteCancel(event: React.PointerEvent<HTMLElement>) {
      // A press that opens a menu is no cancel, and its release may never reach the page.
      if (event.button !== 0 || event.ctrlKey) return;
      cancelling.current = true;
      stopPressWatch();
      // A second press inside the first one's grace keeps what is on screen. While a save is in
      // flight the ✕ does nothing, so there is nothing to hold for.
      setHeld(r.pending || amendInFlight.current ? null : (held ?? liveStatus));
      const pointerId = event.pointerId;
      const button = event.currentTarget;
      const start = button.getBoundingClientRect();
      const scrolled = { x: window.scrollX, y: window.scrollY };
      let moved = false;
      let lifted: { x: number; y: number } | null = null;
      let pressedAgain = false;
      /** A new press began after this one's lift: whatever moves the ✕ from here on is not this press's. */
      let decided = false;
      let grace: ReturnType<typeof setTimeout> | null = null;
      const near = (box: DOMRect, x: number, y: number) =>
        x >= box.left - LIFT_SLOP_PX &&
        x <= box.right + LIFT_SLOP_PX &&
        y >= box.top - LIFT_SLOP_PX &&
        y <= box.bottom + LIFT_SLOP_PX;
      /** Moved on the screen and on the page: a scroll changes only the first. */
      const shifted = (byScreen: number, byScroll: number) =>
        Math.abs(byScreen) > MOVED_PX && Math.abs(byScreen + byScroll) > MOVED_PX;
      /** Whether the ✕ moved during this press, and the point is where it was or where it is. */
      const missedAt = (x: number, y: number) => {
        const box = button.getBoundingClientRect();
        moved ||=
          shifted(box.left - start.left, window.scrollX - scrolled.x) ||
          shifted(box.top - start.top, window.scrollY - scrolled.y);
        return moved && (near(start, x, y) || near(box, x, y));
      };
      const callOff = () => {
        const missed = !decided && lifted !== null && missedAt(lifted.x, lifted.y);
        stopPressWatch();
        cancelling.current = false;
        const now = latest.current;
        if (missed) return now.cancelMissed();
        const active = document.activeElement;
        if (!now.dirty || now.pending) return;
        if (active instanceof Element && inRow(active, rowId)) return;
        void now.commit();
      };
      const onEnd = (ended: PointerEvent) => {
        if (ended.pointerId !== pointerId) return;
        window.removeEventListener('pointerup', onEnd, true);
        window.removeEventListener('pointercancel', onEnd, true);
        if (ended.type === 'pointercancel') return callOff();
        lifted = { x: ended.clientX, y: ended.clientY };
        missedAt(lifted.x, lifted.y);
        grace = setTimeout(callOff, CANCEL_CLICK_GRACE_MS);
      };
      // The next press decides a lifted one at once: a cancel that was missed is done before that press
      // can edit this row, or press the ✕ again and be dragged off.
      const onDown = () => {
        pressedAgain = true;
        if (lifted === null || decided) return;
        if (missedAt(lifted.x, lifted.y)) callOff();
        else decided = true;
      };
      // This press's click on something that moved to where the ✕ was (another set's ✓, say). Not a
      // new press's, and not a key's (`detail` 0).
      const onClick = (click: MouseEvent) => {
        if (lifted === null || pressedAgain || click.detail === 0) return;
        if (click.target instanceof Node && button.contains(click.target)) return;
        if (!missedAt(click.clientX, click.clientY)) return;
        click.preventDefault();
        click.stopPropagation();
        callOff();
      };
      window.addEventListener('pointerup', onEnd, true);
      window.addEventListener('pointercancel', onEnd, true);
      window.addEventListener('pointerdown', onDown, true);
      window.addEventListener('click', onClick, true);
      endPressWatch.current = () => {
        window.removeEventListener('pointerup', onEnd, true);
        window.removeEventListener('pointercancel', onEnd, true);
        window.removeEventListener('pointerdown', onDown, true);
        window.removeEventListener('click', onClick, true);
        if (grace !== null) clearTimeout(grace);
      };
    },
    /** The ✓ (`at`: its `event.timeStamp`): saves an open Change; un-ticks only if no edit was open. */
    pressTick(at: number) {
      const inEdit = pressBeganInEdit.current;
      pressBeganInEdit.current = false;
      if (dirty) return commit();
      if (inEdit) return;
      return r.press(at);
    },
    /**
     * Any control's blur, on the row's container (React's `onBlur` bubbles): sends the Change once
     * focus has left the row, never on a window blur.
     */
    onRowBlur(event: React.FocusEvent<HTMLElement>) {
      if (!dirty || cancelling.current) return;
      const to = event.relatedTarget;
      if (to instanceof Element && inRow(to, rowId)) return;
      // The window lost focus (another app, the lock screen): the control is still the page's
      // active element, which a blur within the page never leaves it as. 🔴 `target`, not
      // `currentTarget`: on the row's container that is the `<div>`/`<tr>`, which never has focus.
      if (document.activeElement === event.target) return;
      void commit();
    },
    /**
     * Escape anywhere in the row, on its container. While the row is changed and not saving, it
     * reverts; from a button the revert removes (the ✕, Try again), focus moves to the ✓ first, as
     * the ✕ does. On a clean row, Escape in a field still clears a kept number's line or an error,
     * and from a button does nothing, so another control's Escape is never taken. An event from a
     * portaled descendant (outside the row's own DOM) is ignored.
     */
    onRowKeyDown(event: React.KeyboardEvent<HTMLElement>) {
      if (event.key !== 'Escape') return;
      const from = event.target;
      if (!(from instanceof Node) || !event.currentTarget.contains(from)) return;
      const fromField = from instanceof HTMLInputElement;
      if (dirty) {
        // Prevented even while saving, as the field's own Escape was: a sheet around the row must
        // not close on it.
        event.preventDefault();
        if (r.pending) return;
        if (!fromField) tickRef.current?.focus();
        revert();
      } else if (fromField) {
        revert();
      }
    },
  };
}

export type RowChange = ReturnType<typeof useChange>;
