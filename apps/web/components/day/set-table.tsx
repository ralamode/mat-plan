'use client';

import {
  MAX_SETS_PER_MOVEMENT,
  rowCopy,
  type DayItem,
  type DayRow,
  type DayWorkout,
  type RowCopy,
  type RowCopyInput,
  type RowValues,
} from '@mat-plan/shared';
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
  type RefObject,
} from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { useDay } from './day-context';
import { ChangeInput, hasRowStatus, RowStatus } from './change-parts';
import { DAY_COPY } from './day-copy';
import {
  copyNote,
  fieldsOf,
  fieldText,
  previousParts,
  spokenValues,
  type RowField,
} from './row-values';
import { changeRowProps, inRow, useChange } from './use-change';
import { useEarlyInput } from './use-early-input';
import { focusName, useFieldGone, useGoneWithFocus } from './use-name-focus';
import { useReports } from './use-reports';
import { rowAccess, rowName, useRow, type ShownReport } from './use-row';
import {
  CARD_CLASS,
  fieldHeader,
  ItemHeading,
  LOGGED_CARD_CLASS,
  ON_TINT_BUTTON_FOCUS_CLASS,
  RowInput,
  OtherUnitLine,
  OtherUnitNote,
  QuantityCellText,
  rowUnitLine,
  secondaryText,
  Tick,
  useOtherUnitNote,
  type UnitNote,
  TINT_CLASS,
  useFocusRefusedField,
} from './row-parts';

/**
 * An item logged set by set, as a table of its sets (FAM-1 step 13b; plan §5: "set rows as a list or
 * a table with headers"): Set, Previous, a column per field, ✓.
 *
 * - **Previous is left out on a day that cannot be written** (D33), column and all.
 * - **"+ Add set"** adds one empty row past the highest, kept until it is ticked; while an added
 *   row that was never stored is there the button is gone, so added sets come one at a time
 *   (maintainer, 2026-11-16). An added row that is never ticked is gone on reload, as typed text is.
 * - **An extra set ticked and then un-ticked does not hold "+ Add set"** (maintainer, 2026-12-22,
 *   B-20261222-0835, narrowing the 2026-11-16 rule to added sets that were never saved): it was
 *   stored, so the next set is numbered past it, and a gap such as 1, 2, 3, 5 may follow.
 * - **"Remove set n"** (Beta 1 L7; chunk 3a L1-5) takes "+ Add set"'s place while that row is the
 *   last set and nothing of it is or may be stored (`useRow`'s `removable`): it removes the row,
 *   says so, and focus goes to "+ Add set", back in its place. A set ticked and then un-ticked was
 *   stored, so it gets none (its ✓ re-ticks it); nor does one whose ✓ came back unsure.
 * - **A row shown this visit stays for the visit** (D20): the page's data lists a writable day's
 *   prescribed sets plus those *logged* beyond them, so un-ticking an extra set drops it from the
 *   data; it keeps its row here, un-ticked, so it can be ticked back.
 * - **A row whose prescription was removed** (D7) has no fields: it shows what was logged, and can
 *   be un-ticked and ticked back.
 * - **A set the program cuts goes, and focus in its row goes to the exercise's name** (`rowGone`),
 *   without scrolling, with one sentence. Not to another set: a number half typed would land in the
 *   wrong set, and Enter on an empty ✓ logs one. Nor to "+ Add set": Enter would put the set back.
 * - The card looks done only when every set shown is logged, as v12's does: logged as the row shows
 *   it, so a ✓, an un-tick or a refusal changes the card with the row (PERF-3 1a).
 *
 * Widths at 360px (card inner 302px, 288px inside a superset): the table is `table-fixed`, with
 * fixed columns for the set number, each field and the ✓, and Previous takes the rest; Previous
 * renders as two unbreakable parts (`22.5 lb`, `× 10`) so it wraps between them, never inside one.
 *
 * **In a small card** (chunk 3a L1-6; the card is a container, `CARD_CLASS`), two steps:
 * - `compact:` Previous leaves its column (zero wide, its text kept for a screen reader) and shows
 *   on a line of its own under the set, seen only; the fields take widths sized for their widest
 *   value; the ✓ column takes the spare width, its 44px ✓ at the right edge with 8px kept before it
 *   (an empty ✓ logs a set, D13).
 * - `two-line:` the Set column goes too (its number kept for a screen reader), and "Set N" shows on
 *   a line of its own above the set's fields. Still one row per set to assistive technology.
 * The arithmetic: `docs/features/day-page.md` invariant 31.
 */
export function SetItem({
  workout,
  cardKey,
  item,
  label,
  cardRef,
}: {
  workout: DayWorkout;
  cardKey: string;
  item: DayItem;
  label: string | null;
  cardRef: Ref<HTMLLIElement>;
}) {
  const day = useDay();
  const addedFocus = useRef<HTMLInputElement | null>(null);
  /** Set when "+ Add set" is pressed: the added row's first field takes focus once it is shown. */
  const focusAdded = useRef(false);
  const addSetRef = useRef<HTMLButtonElement | null>(null);
  /** Set when "Remove set n" is pressed: "+ Add set" takes focus once it is back (L7). */
  const focusAddSet = useRef(false);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const fields = fieldsOf(item);
  const { canWrite: writable, canLog } = rowAccess(day.readOnly, workout, item);

  // What each row reports: whether it shows a message, and what it shows (logged or not, PERF-3 1a).
  const [withMessage, reportMessage] = useReports<number, true>();
  const [shown, reportShown] = useReports<number, boolean>();
  // Which rows could be removed: never logged, nothing in flight (L7, `useRow`'s `removable`).
  const [removable, reportRemovable] = useReports<number, true>();
  // Which rows hold, or held this visit, a stored entry, and whether a number is typed over one that
  // is un-ticked (`useRow`'s `stored` and `typedOver`).
  const [storedRows, reportStored] = useReports<number, StoredRow>();
  // L4 (chunk 3a § L1-2): the reps each row shows logged, so an empty set copies the set before as
  // it shows NOW (a ✓ still saving included), not as the page's data last said; a row that has not
  // reported reads its prop.
  const [repsShown, reportReps] = useReports<number, RepsShown>();
  // The sets this visit keeps beyond the page's data: every set the page has shown logged (so an
  // un-ticked one keeps its row when the data drops it), and every set added here. A set the page
  // listed but never logged is not kept: if the program cuts it, it goes.
  const loggedSets = item.rows.filter((r) => r.logged).map((r) => r.set);
  const [kept, setKept] = useState<ReadonlySet<number>>(() => new Set(loggedSets));
  if (loggedSets.some((set) => !kept.has(set))) setKept(new Set([...kept, ...loggedSets]));
  const fromPage = new Map(item.rows.map((r) => [r.set, r]));
  // A day that cannot be written shows the page's rows only: nothing kept here can be ticked there.
  const rows: DayRow[] = [...new Set([...(writable ? kept : []), ...fromPage.keys()])]
    .sort((a, b) => a - b)
    .map((set) => fromPage.get(set) ?? { set, previous: null, logged: null });
  // The rows beyond the page's data: an added set not ticked yet, or an extra set un-ticked. Only
  // one never stored holds "+ Add set" back: one at a time.
  const extras = rows.filter((r) => !fromPage.has(r.set));
  const pendingExtra = extras.some((r) => !storedRows.has(r.set));
  // 12c-iii: an added set not ticked keeps its workout open ("Collapse" is not offered), and so does
  // an un-ticked extra with a number typed over it: nothing typed is ever behind the line.
  const unsavedExtra = extras.some((r) => storedRows.get(r.set) !== 'quiet');
  const { setRowBusy } = day;
  const extraKey = `${cardKey}/extra`;
  useEffect(() => {
    if (!unsavedExtra) return;
    setRowBusy(extraKey, true);
    return () => setRowBusy(extraKey, false);
  }, [unsavedExtra, extraKey, setRowBusy]);
  // The next set past the highest shown: the rows need not run without a gap.
  const nextSet = Math.max(0, ...rows.map((r) => r.set)) + 1;
  const canAdd = canLog && !pendingExtra && nextSet <= MAX_SETS_PER_MOVEMENT;
  // L7: the last set, when it is an added one this visit that nothing has stored.
  const last = rows.at(-1);
  const removeSet =
    writable && last && !fromPage.has(last.set) && removable.has(last.set) ? last.set : null;
  // Every row as it shows now, so the card changes in the same paint as the row it waits on (a ✓,
  // an un-tick, a refusal); a row that has not reported shows its prop (day-page.md invariant 26).
  const allDone = rows.length > 0 && rows.every((r) => shown.get(r.set) ?? r.logged !== null);
  // No tint while a row shows a message: `destructive` is under AA on it (see `TINT_CLASS`).
  const onTint = allDone && withMessage.size === 0;
  // Previous is for choosing what to log: none on a day that cannot be written (D33), and none for
  // a removed item, which cannot be logged again (its `previous` is always null).
  const showPrevious = writable && item.prescriptionPublicId !== null;
  // The other-unit note, once for the item under its heading (#688 follow-up), kept for the visit.
  const noteUnit = useOtherUnitNote(item);
  const noteId = useId();

  // L4: what each set's empty reps field copies, by the writer's own rule (`rowCopy`) over the rows
  // as they show; nothing unless the page copies (`copiesReps`) and the day
  // can be logged.
  const copyRows: RowCopyInput['rows'] = rows.map((r) => ({
    set: r.set,
    logged: loggedFromReport(repsShown.get(r.set), r),
  }));
  const copies = new Map<number, RowCopy>();
  if (day.copiesReps && canLog) {
    const input = { trackingType: item.trackingType, target: item.target, rows: copyRows };
    for (const r of copyRows) {
      const copy = r.logged ? null : rowCopy(input, r.set);
      if (copy) copies.set(r.set, copy);
    }
  }
  // The copy line (the prototype's `day.copy.all`): one per run of adjacent rows that copy one set,
  // naming only sets whose reps field shows empty. A set with reps typed in copies nothing until
  // they are cleared, and a set with a write in flight shows no field (`busy`).
  const copyLines: { source: number; from: number; to: number; toIndex: number; reps: number }[] =
    [];
  rows.forEach((r, index) => {
    const copy = copies.get(r.set);
    const report = repsShown.get(r.set);
    if (!copy || report === 'typed' || report === 'busy') return;
    const run = copyLines.at(-1);
    if (run && run.source === copy.set && run.toIndex === index - 1) {
      run.to = r.set;
      run.toIndex = index;
    } else
      copyLines.push({ source: copy.set, from: r.set, to: r.set, toIndex: index, reps: copy.reps });
  });
  const repsOf = (set: number) => copyRows.find((r) => r.set === set)?.logged?.values ?? null;

  // The added row's first field takes focus once it is on screen, and only then; after a Remove,
  // "+ Add set" does, once it is back.
  useEffect(() => {
    if (focusAddSet.current) {
      focusAddSet.current = false;
      addSetRef.current?.focus();
    }
    if (!focusAdded.current) return;
    focusAdded.current = false;
    addedFocus.current?.focus();
  }, [rows.length]);

  // What the card holds after this commit, for the microtasks of `rowGone` and `removeGone`.
  const latest = useRef({ readOnly: day.readOnly, item, announce: day.announce });
  useLayoutEffect(() => {
    latest.current = { readOnly: day.readOnly, item, announce: day.announce };
  });
  /**
   * A row that held focus is going (`SetRow`'s unmount): once the commit is done, the exercise's name
   * takes focus, if the card is still there (`useCollapse`'s `cardRef` has the other case) and focus is
   * nowhere (StrictMode's simulated unmount leaves it in the row; `focusName`). Said too, unless the row was
   * `saving` (its set may come back logged) or the day is now read-only (the closed notice says why
   * the rows went). A workout moved off this day is said: nothing else says it.
   */
  const rowGone = useCallback((set: number, saving: boolean) => {
    queueMicrotask(() => {
      if (!focusName(nameRef)) return;
      const { readOnly, item, announce } = latest.current;
      // `elsewhere`: often on the refresh this phone's own ✓ brought, whose sentence is read too.
      if (!readOnly && !saving) announce(DAY_COPY.setCut(item.name, set), 'elsewhere');
    });
  }, []);
  /**
   * "Remove set n" went with focus on it and focus is nowhere (after its own press "+ Add set" has it): the
   * program lists the set now, or another phone logged it or a later one. Says which, from the page's
   * data; nothing when the data has neither (its own ✓ is saving).
   */
  const removeGone = (set: number) => {
    queueMicrotask(() => {
      if (!focusName(nameRef)) return;
      const { readOnly, item, announce } = latest.current;
      const row = item.rows.find((r) => r.set === set) ?? item.rows.at(-1);
      if (readOnly || !row || row.set < set) return;
      announce(
        row.logged
          ? DAY_COPY.announce.savedAs(rowName(item, row), spokenValues(row.logged.values))
          : DAY_COPY.setListed(item.name, row.set),
        'elsewhere',
      );
    });
  };

  return (
    <li
      ref={cardRef}
      className={cn(CARD_CLASS, allDone && LOGGED_CARD_CLASS, onTint && TINT_CLASS)}
    >
      <ItemHeading item={item} label={label} onTint={onTint} nameRef={nameRef} />
      {noteUnit ? <OtherUnitNote item={item} from={noteUnit} id={noteId} onTint={onTint} /> : null}
      <table className="mt-2 w-full table-fixed border-collapse text-sm">
        <caption className="sr-only">{item.name}</caption>
        <colgroup>
          <col className="w-7 two-line:w-0" />
          {showPrevious ? <col className="compact:w-0" /> : null}
          {fields.map((field) => (
            <col key={field} className={fieldColumnClass(field, canLog, showPrevious)} />
          ))}
          {/* A wider ✓ column keeps the ✓ clear of the last field: an empty ✓ logs a set (D13). */}
          <col className={TICK_COLUMN_CLASS} />
        </colgroup>
        <thead>
          <tr className={secondaryText(onTint)}>
            <th scope="col" className="py-1 text-left font-normal">
              <span className="two-line:sr-only">{DAY_COPY.set}</span>
            </th>
            {showPrevious ? (
              <th scope="col" className="py-1 text-left font-normal compact:p-0">
                <span className="compact:sr-only">{DAY_COPY.previous}</span>
              </th>
            ) : null}
            {fields.map((field) => (
              <th key={field} scope="col" className="px-0.5 py-1 text-center font-normal">
                {fieldHeader(item, field)}
              </th>
            ))}
            <th scope="col" className="py-1 text-center font-normal compact:text-right">
              {/* Over the ✓ at the column's right edge: as wide as the ✓, its glyph centred. */}
              <span
                aria-hidden="true"
                className="compact:inline-block compact:w-[44px] compact:text-center"
              >
                ✓
              </span>
              <span className="sr-only">{DAY_COPY.logged}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <SetRow
              key={row.set}
              workout={workout}
              cardKey={cardKey}
              item={item}
              row={row}
              fields={fields}
              showPrevious={showPrevious}
              onTint={onTint}
              onMessage={reportMessage}
              onShown={reportShown}
              onRemovable={reportRemovable}
              onStored={reportStored}
              onGone={rowGone}
              nameRef={nameRef}
              onReps={day.copiesReps && canLog ? reportReps : undefined}
              copy={copies.get(row.set) ?? null}
              copySource={repsOf}
              unitNote={noteUnit ? { id: noteId, unit: noteUnit } : undefined}
              focusRef={row.set === nextSet - 1 && !fromPage.has(row.set) ? addedFocus : undefined}
            />
          ))}
        </tbody>
      </table>
      {/* L4: under the table, before "+ Add set" (a held prototype difference: the prototype puts it
          above the first later set, which moves the rows under a thumb). Each empty field it names
          is described by its own hint, not by this line (plan § L1-2: one sentence, not two). */}
      {copyLines.map((line) => (
        <p key={line.from} className={cn('mt-1 text-sm', secondaryText(onTint))}>
          {DAY_COPY.copyLine(line.from, line.to, line.source, String(line.reps))}
        </p>
      ))}
      {/* Two elements, keyed apart: focus moves to "+ Add set" (it is not the same button renamed). */}
      {removeSet !== null ? (
        <RemoveSetButton
          key="remove-set"
          name={item.name}
          set={removeSet}
          onGone={() => removeGone(removeSet)}
          onRemove={() => {
            focusAddSet.current = true;
            setKept(new Set([...kept].filter((set) => set !== removeSet)));
            day.announce(DAY_COPY.setRemoved(item.name, removeSet));
          }}
        />
      ) : canAdd ? (
        <Button
          key="add-set"
          ref={addSetRef}
          type="button"
          variant="ghost"
          className={cn('mt-1 px-2', ON_TINT_BUTTON_FOCUS_CLASS)}
          aria-label={DAY_COPY.addSetTo(item.name)}
          onClick={() => {
            focusAdded.current = true;
            setKept(new Set([...kept, nextSet]));
            day.announce(DAY_COPY.setAdded(item.name, nextSet));
          }}
        >
          {DAY_COPY.addSet}
        </Button>
      ) : null}
    </li>
  );
}

/** "Remove set n". Its own component, so its unmount says when it went while it held focus. */
function RemoveSetButton({
  name,
  set,
  onGone,
  onRemove,
}: {
  name: string;
  set: number;
  onGone: () => void;
  onRemove: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useGoneWithFocus(ref, onGone);
  return (
    <Button
      ref={ref}
      type="button"
      variant="ghost"
      className={cn('mt-1 px-2', ON_TINT_BUTTON_FOCUS_CLASS)}
      aria-label={DAY_COPY.removeSetLabel(name, set)}
      onClick={onRemove}
    >
      {DAY_COPY.removeSet(set)}
    </Button>
  );
}

/**
 * The ✓ column, and the inset that puts the Change ✕ on the line below exactly under the ✓: the
 * 44px ✓ is centred in the column, (56 − 44) / 2 = 6px from its right. Change one, change both.
 * In a `compact:` card the column takes the spare width and the ✓ sits at its right edge
 * (`TICK_CELL_CLASS`), so the ✕ has no inset and is the ✓'s 44px wide.
 */
const TICK_COLUMN_CLASS = 'w-14 compact:w-auto';
const TICK_CELL_CLASS = 'py-1 compact:pl-[8px]';
const UNDER_TICK_CLASS =
  'mr-1.5 compact:mr-0 compact:[&_button]:w-[44px] compact:[&_button]:min-w-[44px]';

/**
 * A field's column. A load is `w-16` where it is a field: its content box (64px less the cell's and
 * the field's padding and a 2px border) holds a six-character load (`1012.5`, 51px at 16px), which
 * `w-14` clipped once a logged load became a Change field (13b-ii). Reps stay `w-14` (`1000` is 38px).
 *
 * In a `compact:` card (L1-6), each is sized from its widest value in the field's own 1rem text,
 * measured in Geist: `1012.5` 3.2rem, `1000` 2.4rem; plus the field's and the cell's `px-0.5`
 * (0.5rem together) and a typed-over field's 2px border each side (4px).
 *
 * A read-only day's logged values take the same compact widths (L1-7): left to share the spare width
 * with the ✓ column, a logged `1012.5` (its medium weight is wider than the field's) needed 109px in
 * a 91px cell at 320px with 200% text.
 */
function fieldColumnClass(field: RowField, canLog: boolean, showPrevious: boolean) {
  const compact =
    field === 'quantity' ? 'compact:w-[calc(3.7rem+4px)]' : 'compact:w-[calc(2.9rem+4px)]';
  if (canLog) return cn(field === 'quantity' ? 'w-16' : 'w-14', compact);
  return cn(showPrevious && 'w-16', compact);
}

/** A row that holds, or held this visit, a stored entry: `typed` with a number typed over an un-tick. */
type StoredRow = 'quiet' | 'typed';

/**
 * What a row reports of its logged reps (L4): the number, `none` when it shows logged without reps,
 * `unlogged` when it shows nothing logged, `typed` when it shows nothing logged with reps typed in
 * (it copies nothing, so the copy line leaves it out). Primitives, so a report that changes nothing
 * re-renders nothing (`useReports`).
 */
type RepsShown = number | 'none' | 'unlogged' | 'typed' | 'busy';

/** A row as `rowCopy` reads it: as it reported itself, else as the page's data has it. */
function loggedFromReport(
  report: RepsShown | undefined,
  row: DayRow,
): RowCopyInput['rows'][number]['logged'] {
  if (report === undefined) return row.logged;
  if (report === 'unlogged' || report === 'typed' || report === 'busy') return null;
  return { values: report === 'none' ? { quantities: [] } : { quantities: [], reps: report } };
}

/** One set: its number, Previous, a field per value (or the logged values, or Change's), the ✓. */
function SetRow({
  workout,
  cardKey,
  item,
  row,
  fields,
  showPrevious,
  onTint,
  onMessage,
  onShown,
  onRemovable,
  onStored,
  onGone,
  nameRef,
  onReps,
  copy,
  copySource,
  unitNote,
  focusRef,
}: {
  workout: DayWorkout;
  cardKey: string;
  item: DayItem;
  row: DayRow;
  fields: RowField[];
  showPrevious: boolean;
  onTint: boolean;
  /** Reports whether this row shows a message, so the card drops its tint. */
  onMessage: (set: number, has: true | undefined) => void;
  /** Reports what this row shows (logged or not), so the card's "all done" look follows it. */
  onShown: ShownReport;
  /** Reports whether this row could be removed (L7): never logged, nothing in flight. */
  onRemovable: (set: number, removable: true | undefined) => void;
  /** Reports that this row holds, or held this visit, a stored entry, and any number typed over it. */
  onStored: (set: number, stored: StoredRow | undefined) => void;
  /** Called as this row unmounts holding focus; `saving`: with a write in flight or a tap kept. */
  onGone: (set: number, saving: boolean) => void;
  /** The exercise's name: a field that goes while its row stays hands focus to it. */
  nameRef: RefObject<HTMLHeadingElement | null>;
  /** Reports the reps this row shows logged (L4), so a later set copies them. */
  onReps?: (set: number, reps: RepsShown | undefined) => void;
  /** What this set's empty reps field copies (L4), `null` for none. */
  copy: RowCopy | null;
  /** What set n shows logged now, for the logged cell's "as set n" (L4). */
  copySource: (set: number) => RowValues | null;
  /** The item's other-unit note, when it shows: a logged row in its unit points at it (`rowUnitLine`). */
  unitNote?: UnitNote;
  focusRef?: React.RefObject<HTMLInputElement | null>;
}) {
  const inputs = useRef<Partial<Record<RowField, HTMLInputElement | null>>>({});
  const tickRef = useRef<HTMLButtonElement>(null);
  const r = useRow(workout, cardKey, item, row, onShown, copy);
  const errorId = useId();
  const rowId = useId();
  const change = useChange(r, item, row, rowId, tickRef);
  const name = rowName(item, row);
  useFocusRefusedField(r, inputs, fields[0], rowId);
  useEarlyInput(r, change, inputs, tickRef);
  const fieldGone = useFieldGone(r, name, nameRef);
  const hasMessage = r.error !== null;
  const status = hasRowStatus(r, change);
  const { set } = row;
  // A layout effect, so the card drops its tint before the paint. The case it protects is a REFUSED
  // CHANGE (Reload included): that refusal does not change what the row shows, so `use-row.ts`'s
  // layout effect schedules nothing, and a passive message effect would let the card paint its tint
  // under "not saved". (A refused un-tick is safe either way: React flushes pending passive effects
  // before the sync re-render its own layout effect schedules.) No jsdom test pins the Change case,
  // since jsdom does not paint; accepted.
  useLayoutEffect(() => {
    if (!hasMessage) return;
    onMessage(set, true);
    return () => onMessage(set, undefined);
  }, [hasMessage, onMessage, set]);
  // Before the paint too, so "Remove set n" never shows for a commit while its row is saving.
  const { removable } = r;
  useLayoutEffect(() => {
    if (!removable) return;
    onRemovable(set, true);
    return () => onRemovable(set, undefined);
  }, [removable, onRemovable, set]);
  // Before the paint as well, so "+ Add set" comes back in the same paint as an added set's ✓ shows
  // saved, not one later. No jsdom test pins it, since jsdom does not paint; accepted.
  const storedRow: StoredRow | undefined = !r.stored ? undefined : r.typedOver ? 'typed' : 'quiet';
  useLayoutEffect(() => {
    if (!storedRow) return;
    onStored(set, storedRow);
    return () => onStored(set, undefined);
  }, [storedRow, onStored, set]);
  // L4: the reps this row will hold saved, reported before the paint so a later set's copy and its
  // muted field change in the same paint as this row's ✓. What is saved or in flight, never what a
  // tap kept behind a save shows: the writer runs the writes in the order sent, and a kept tap goes
  // after the answer. A row with a write or a kept tap and nothing saved is `busy`: no source, and
  // not named on the copy line. Reported only on a page that copies (`onReps`).
  const repsShown: RepsShown = r.saved
    ? (r.saved.reps ?? 'none')
    : r.pending || r.logged
      ? 'busy'
      : r.text.reps.trim() === ''
        ? 'unlogged'
        : 'typed';
  useLayoutEffect(() => {
    if (!onReps) return;
    onReps(set, repsShown);
    return () => onReps(set, undefined);
  }, [repsShown, onReps, set]);
  // Focus in this row (its fields, its ✓, or a button on its status line) when it unmounts. Read in
  // the cleanup, which runs before the row leaves the document, so focus is still where it was.
  const saving = useRef(false);
  useLayoutEffect(() => {
    saving.current = r.pending;
  }, [r.pending]);
  useLayoutEffect(
    () => () => {
      const active = document.activeElement;
      if (active && inRow(active, rowId)) onGone(set, saving.current);
    },
    [onGone, set, rowId],
  );
  const shownValues = r.logged ?? r.kept;
  // "as set n" or "copied" under logged reps that came from another set (L4).
  const note =
    r.logged && r.copiedFrom !== null
      ? copyNote(r.copiedFrom, r.logged.reps, copySource(r.copiedFrom))
      : null;
  // Its own line under the number, in small text: "as set 12" is wider than the reps column
  // (invariant 31), so it may break after "as", never inside "set 12".
  const noteText = note?.replace(/ (\d+)$/, '\u00a0$1') ?? null;
  const noteLine = noteText ? (
    <span className="block text-xs font-normal tabular-nums">{noteText}</span>
  ) : null;
  // Under a Change field, the note sits inside the field's own 44px box, over a 1rem bottom padding,
  // instead of adding a line under it, so the row keeps its height when the save answers and when
  // a first keystroke drops the note (#1066 UX P1-1). It takes no taps (they reach the field) and
  // describes the field. Where it may need two lines, a compact table (a phone with large text) or
  // "as set 10" and up (invariant 31), it goes under the field instead, as in a logged cell without
  // Change: inside, a second line would grow upward over the number.
  const noteBase = useId();
  const noteInside = r.copiedFrom !== null && r.copiedFrom < 10;
  const changeNoteShown = (field: RowField) =>
    field === 'reps' && noteText !== null && !change.fieldDirty(field);
  // The second line: Change's or a message (`status`), then the other-unit line when the row has one.
  const unitLine = rowUnitLine(r, errorId, unitNote);
  const changeFields = change.fields;
  const previous = row.previous ? previousParts(item, row.previous) : null;
  // Every column, for a line that spans the row.
  const span = fields.length + (showPrevious ? 3 : 2);

  return (
    <>
      {/* `two-line:` the set's first line, seen only: the row header below says the same. */}
      <tr aria-hidden="true" className="hidden two-line:table-row">
        <td colSpan={span} className="pt-1 font-medium tabular-nums">
          {DAY_COPY.setLine(row.set)}
        </td>
      </tr>
      <tr {...changeRowProps(rowId, change)}>
        <th scope="row" className="py-1 text-left font-normal tabular-nums two-line:p-0">
          <span className="two-line:sr-only">{row.set}</span>
        </th>
        {showPrevious ? (
          <td className={cn('py-1 pr-1 tabular-nums compact:p-0', secondaryText(onTint))}>
            <span className="compact:sr-only">
              {previous ? (
                <PreviousParts parts={previous} />
              ) : (
                <>
                  <span aria-hidden="true">—</span>
                  <span className="sr-only">{DAY_COPY.noPrevious}</span>
                </>
              )}
            </span>
          </td>
        ) : null}
        {fields.map((field, index) => (
          <td key={field} className="px-0.5 py-1 text-center">
            {changeFields.includes(field) ? (
              <div className="relative">
                <ChangeInput
                  change={change}
                  item={item}
                  field={field}
                  name={name}
                  lineId={errorId}
                  described={status}
                  unitLineId={unitLine.id}
                  tickRef={tickRef}
                  inputRef={(el) => {
                    inputs.current[field] = el;
                  }}
                  onGone={fieldGone}
                  last={field === changeFields[changeFields.length - 1]}
                  noteId={changeNoteShown(field) ? `${noteBase}-${field}-note` : null}
                  className={cn(
                    'w-full px-0.5 text-center tabular-nums',
                    changeNoteShown(field) && noteInside && 'pb-4 compact:pb-0',
                  )}
                />
                {/* Under a logged set's Change field too, until a number is typed over it, which
                  the note would no longer describe. */}
                {changeNoteShown(field) ? (
                  <span
                    id={`${noteBase}-${field}-note`}
                    className={cn(
                      'block text-xs leading-4 font-normal tabular-nums',
                      noteInside &&
                        'pointer-events-none absolute inset-x-0 bottom-0.5 compact:static',
                    )}
                  >
                    {noteText}
                  </span>
                ) : null}
              </div>
            ) : shownValues || !r.hasField ? (
              <span
                className={cn(
                  'tabular-nums',
                  r.logged ? 'text-base font-medium' : secondaryText(onTint),
                )}
              >
                {shownValues && field === 'quantity' ? (
                  <QuantityCellText
                    item={item}
                    values={shownValues}
                    text={fieldText(item, shownValues, field)}
                  />
                ) : shownValues ? (
                  fieldText(item, shownValues, field)
                ) : (
                  ''
                )}
                {field === 'reps' ? noteLine : null}
              </span>
            ) : (
              <RowInput
                r={r}
                item={item}
                field={field}
                name={name}
                errorId={errorId}
                unitNote={unitNote}
                tickRef={tickRef}
                inputRef={(el) => {
                  inputs.current[field] = el;
                  if (index === 0 && focusRef) focusRef.current = el;
                }}
                onGone={fieldGone}
                last={index === fields.length - 1}
                // `px-0.5`: a six-character load (`1012.5`) fits the load column (`fieldColumnClass`).
                className="w-full px-0.5 text-center tabular-nums"
              />
            )}
          </td>
        ))}
        <td className={TICK_CELL_CLASS}>
          <div className="flex justify-center compact:justify-end">
            <Tick
              r={r}
              change={change}
              described={status}
              label={name}
              errorId={errorId}
              unitNote={unitNote}
              tickRef={tickRef}
            />
          </div>
        </td>
      </tr>
      {status || unitLine.own ? (
        <tr {...changeRowProps(rowId, change)}>
          <td
            colSpan={span}
            // Typed over, the ✕ sits under this row's ✓: twice the room below it as above, so a
            // tap that lands low does not reach the next set's ✓ (which would send this change).
            className={change.dirty ? 'pb-3' : 'pb-1'}
          >
            {/* The status first, so Change's ✕ stays directly under the ✓ (maintainer, 2026-11-17). */}
            {status ? (
              <RowStatus
                r={r}
                change={change}
                lineId={errorId}
                tickRef={tickRef}
                underTickClassName={UNDER_TICK_CLASS}
              />
            ) : null}
            <OtherUnitLine
              r={r}
              item={item}
              errorId={errorId}
              unitNote={unitNote}
              onTint={onTint}
            />
          </td>
        </tr>
      ) : null}
      {/* `compact:` Previous on its own line under the set (the prototype's), after any status line
          so Change's ✕ stays under the ✓. Seen only: the row's Previous cell is what a screen
          reader reads. None when there is no Previous. */}
      {showPrevious && previous ? (
        <tr aria-hidden="true" className="hidden compact:table-row">
          <td colSpan={span} className={cn('pb-1.5 text-sm tabular-nums', secondaryText(onTint))}>
            {DAY_COPY.previousLine} <PreviousParts parts={previous} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/** Previous's parts (`22.5 lb`, `× 10`): the line may break between them, never inside one. */
function PreviousParts({ parts }: { parts: readonly string[] }) {
  return parts.map((part, index) => (
    // The space sits between the parts, outside each: the line may break there only.
    <Fragment key={part}>
      {index > 0 ? ' ' : null}
      <span className="whitespace-nowrap">{part}</span>
    </Fragment>
  ));
}
