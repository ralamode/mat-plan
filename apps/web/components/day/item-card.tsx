'use client';

import {
  hasSetRows,
  quantityText,
  slotQuantity,
  TRACKING_TYPE,
  type DayItem,
  type DayRow,
  type DayWorkout,
} from '@mat-plan/shared';
import { memo, useId, useRef, type Ref } from 'react';

import { cn } from '@/lib/utils';

import { ChangeInput, hasRowStatus, RowStatus } from './change-parts';
import { DAY_COPY } from './day-copy';
import { fieldsOf, formatRowValues, unitSuffix, type RowField } from './row-values';
import { changeRowProps, useChange } from './use-change';
import { useEarlyInput } from './use-early-input';
import { useControlGone } from './use-name-focus';
import { useRow } from './use-row';
import {
  CARD_CLASS,
  ItemHeading,
  LOGGED_CARD_CLASS,
  RowInput,
  OtherUnitLine,
  OtherUnitNote,
  rowUnitLine,
  secondaryText,
  useOtherUnitNote,
  Tick,
  TINT_CLASS,
  useFocusRefusedField,
} from './row-parts';
import { SetItem } from './set-table';

/**
 * One item of a workout, as a card in the workout's list (FAM-1 steps 13 and 13b).
 *
 * A Check, Duration or Count is one row. An item logged set by set is a table of its sets (13b).
 * `label` is its superset label (A1), or `null`.
 */
export const ItemCard = memo(function ItemCard({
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
  /** On the card's `<li>`: `useCollapse` hands focus on when the card goes. */
  cardRef: Ref<HTMLLIElement>;
}) {
  const row = item.rows[0];
  if (!row) {
    // A look-ahead day: the item, with no row to log (for a single row and a set table alike).
    return (
      <li ref={cardRef} className={CARD_CLASS}>
        <ItemHeading item={item} label={label} onTint={false} />
      </li>
    );
  }
  if (hasSetRows(item.trackingType)) {
    return (
      <SetItem workout={workout} cardKey={cardKey} item={item} label={label} cardRef={cardRef} />
    );
  }
  return (
    <SingleItem
      workout={workout}
      cardKey={cardKey}
      item={item}
      row={row}
      label={label}
      cardRef={cardRef}
    />
  );
});

/**
 * The single row of a Check, Duration or Count: what was done last time, the field, the ✓.
 *
 * **Focus never drops to the page.** A field or a button that goes under it hands it to the name (`useControlGone`).
 * The ✓ is the same element in every state, so it keeps focus
 * after a ✓ or an un-tick; while a Change saves it is `aria-disabled`, never `disabled`, which would
 * drop focus (during a ✓ or un-tick it stays usable: a tap then is kept, PERF-3 PR 3). Reload hands
 * focus to the ✓ before its own button goes.
 */
function SingleItem({
  workout,
  cardKey,
  item,
  row,
  label,
  cardRef,
}: {
  workout: DayWorkout;
  cardKey: string;
  item: DayItem;
  row: DayRow;
  label: string | null;
  cardRef: Ref<HTMLLIElement>;
}) {
  const fields = useRef<Partial<Record<RowField, HTMLInputElement | null>>>({});
  const tickRef = useRef<HTMLButtonElement>(null);
  const r = useRow(workout, cardKey, item, row);
  const errorId = useId();
  const rowId = useId();
  const change = useChange(r, item, row, rowId, tickRef);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const controlGone = useControlGone(r, change, item.name, nameRef);
  const status = hasRowStatus(r, change);
  const isCheck = item.trackingType === TRACKING_TYPE.check;
  const previous = row.previous ? slotQuantity(item, row.previous.quantities) : null;
  useFocusRefusedField(r, fields, fieldsOf(item)[0], rowId);
  useEarlyInput(r, change, fields, tickRef);

  let left: string | null = null;
  if (r.logged && isCheck) left = DAY_COPY.done;
  else if (!r.logged && previous && r.canWrite) {
    left = `${DAY_COPY.lastTime} ${quantityText(previous.value, previous.unit)}`;
  }
  const onTint = r.logged !== null && !r.error;
  // The other-unit note under the heading, kept for the visit (#688 follow-up); the row's own line
  // only when it differs (un-ticked) or there is no note (`rowUnitLine`).
  const noteUnit = useOtherUnitNote(item);
  const noteId = useId();
  const unitNote = noteUnit ? { id: noteId, unit: noteUnit } : undefined;

  return (
    <li
      ref={cardRef}
      className={cn(CARD_CLASS, r.logged && LOGGED_CARD_CLASS, onTint && TINT_CLASS)}
    >
      <ItemHeading item={item} label={label} onTint={onTint} nameRef={nameRef} />
      {noteUnit ? <OtherUnitNote item={item} from={noteUnit} id={noteId} onTint={onTint} /> : null}
      {/* Change's row starts below the name, as in a set table: the name takes focus, and a tap on it
          must send a typed Change as any tap outside the row does (D43). */}
      <div {...changeRowProps(rowId, change)}>
        {/* In a `compact:` card (L1-6) the row wraps: "Last time" (or "Done") on its own line, the
          field, its unit and the ✓ under it at the right, so the text never paints over the field. */}
        <div className="mt-2 flex items-center gap-2 compact:flex-wrap compact:justify-end">
          <span
            // With nothing to say it is only the spacer that pushes the controls right, which
            // `compact:justify-end` does instead: hidden there, it costs the line no gap.
            className={cn(
              'min-w-0 flex-1 text-sm',
              left ? !isCheck && 'compact:basis-full' : 'compact:hidden',
              secondaryText(onTint),
            )}
          >
            {left}
          </span>
          {change.editable && item.unit ? (
            <>
              <ChangeInput
                change={change}
                item={item}
                field="quantity"
                name={item.name}
                lineId={errorId}
                described={status}
                unitLineId={rowUnitLine(r, errorId, unitNote).id}
                tickRef={tickRef}
                inputRef={(el) => {
                  fields.current.quantity = el;
                }}
                onGone={controlGone}
                className="w-20 shrink-0 text-right tabular-nums compact:w-[calc(3.7rem+4px)]"
              />
              {unitSuffix(item.unit) ? (
                <span className={cn('shrink-0 text-sm', secondaryText(onTint))}>
                  {unitSuffix(item.unit)}
                </span>
              ) : null}
            </>
          ) : r.logged ? (
            !isCheck && (
              <span className="shrink-0 text-base font-medium tabular-nums">
                {formatRowValues(r.logged)}
              </span>
            )
          ) : r.kept ? (
            <span className="text-muted-foreground shrink-0 text-base tabular-nums">
              {formatRowValues(r.kept)}
            </span>
          ) : r.hasField && item.unit ? (
            <>
              <RowInput
                r={r}
                item={item}
                field="quantity"
                name={item.name}
                errorId={errorId}
                unitNote={unitNote}
                tickRef={tickRef}
                inputRef={(el) => {
                  fields.current.quantity = el;
                }}
                onGone={controlGone}
                className="w-20 shrink-0 text-right tabular-nums compact:w-[calc(3.7rem+4px)]"
              />
              {unitSuffix(item.unit) ? (
                <span className="text-muted-foreground shrink-0 text-sm">
                  {unitSuffix(item.unit)}
                </span>
              ) : null}
            </>
          ) : null}
          <Tick
            r={r}
            change={change}
            described={status}
            label={item.name}
            errorId={errorId}
            unitNote={unitNote}
            tickRef={tickRef}
            onGone={controlGone}
          />
        </div>
        <div className="mt-2 empty:hidden">
          <RowStatus
            r={r}
            change={change}
            lineId={errorId}
            tickRef={tickRef}
            onGone={controlGone}
          />
        </div>
        {/* 12d-iii: a sibling after the status slot, as in the set table, so a message never
          replaces it and the status stays next to the row. */}
        {rowUnitLine(r, errorId, unitNote).own ? (
          <div className="mt-2">
            <OtherUnitLine
              r={r}
              item={item}
              errorId={errorId}
              unitNote={unitNote}
              onTint={onTint}
            />
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** A field's column header: `lb`, `Sec`, `yd`, `Reps`. */
