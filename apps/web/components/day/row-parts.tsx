'use client';

import {
  SUPERVISION_LABELS,
  TRACKING_TYPE,
  type DayItem,
  type RowValues,
  type Unit,
} from '@mat-plan/shared';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type Ref,
  type RefObject,
} from 'react';

import { Button } from '@/components/ui/button';
import {
  FOCUS_TARGET_CLASS,
  INPUT_CLASS,
  NAME_WRAP_CLASS,
  SAVING_LABEL,
  TICK_FOCUS_CLASS,
} from '@/lib/constants';
import { LOGS_ON_TAP_ATTRIBUTE } from '@/lib/early-tap';
import { cn } from '@/lib/utils';

import { useDay } from './day-context';
import { DAY_COPY } from './day-copy';
import {
  fieldsOf,
  otherUnitOf,
  otherUnitsOf,
  placeholderOf,
  unitSpoken,
  unitSuffix,
  type RowField,
} from './row-values';
import { inRow, type RowChange } from './use-change';
import { useGoneWithFocus, type GoneControl } from './use-name-focus';
import { useRow } from './use-row';

/**
 * The parts a day row is built from (FAM-1 steps 13 and 13b), shared by the single row
 * (`item-card.tsx`) and the set table (`set-table.tsx`): the card's classes, the item's heading,
 * the ✓, a row's message, a number field and the hook that focuses a refused one.
 */
/**
 * An item's card, and how a logged one looks (`docs/design.md` → the `done` tokens): a `border-done`
 * edge, which is the boundary, and a `done-surface` tint, which is decoration. Secondary text on the
 * tint is `done-muted-foreground`, for its green hue and margin (`muted-foreground` is 4.57:1 there).
 *
 * ⚠️ **No tint while the row shows a message.** `destructive` text is 4.30:1 on the light tint,
 * under AA, and a failed un-tick puts "Still logged…" on a logged row. The edge and the filled ✓
 * still say it is logged.
 *
 * **The card is painted the page's colour** (`bg-background`), so it stands out on its workout's
 * band in both themes, and the un-ticked ✓ and the fields, `bg-background` too, stay flush with it
 * (td-day-section-bands, Q3). A logged card's `TINT_CLASS` replaces it (`cn`, last wins).
 */
/** The page's colour, where something sits on a workout's band: an item card, the "N not saved" chip. */
export const ON_BAND_SURFACE_CLASS = 'bg-background';
/**
 * An item's card. **A container** (`@container`): its rows lay out by the card's own content box
 * (`compact:` and `two-line:`, `app/globals.css`), not the screen's (chunk 3a L1-6). At `narrow:` its
 * side padding is 6px (the prototype's enlarged-text rule), so a set row keeps 12px more.
 */
export const CARD_CLASS = `${ON_BAND_SURFACE_CLASS} @container rounded-xl border p-3 narrow:px-[6px]`;
export const LOGGED_CARD_CLASS = 'border-done';
export const TINT_CLASS = 'bg-done-surface';
export const secondaryText = (onTint: boolean) =>
  onTint ? 'text-done-muted-foreground' : 'text-muted-foreground';

/**
 * A field's focus ring: the ✓'s foreground outline, so a field on the tint focuses the way the ✓
 * beside it does (docs/design.md: the offset outline over a `done` fill), with a 1px offset so the
 * ring (4px) stays inside the 4px between two fields. Under forced colours `globals.css`'s rule owns
 * the outline, so `--forced-focus-offset` keeps the same 1px there (its default is 2px).
 */
const FIELD_FOCUS_CLASS = `focus-visible:ring-0 ${TICK_FOCUS_CLASS.replace(
  'focus-visible:outline-offset-2',
  'focus-visible:outline-offset-1',
)} [--forced-focus-offset:1px]`;

/**
 * A logged number that Change can edit (13b-ii; maintainer, 2026-11-16): a green-edged field in the
 * card's own logged look, so a bordered well means editable and a read-only day's plain text does
 * not.
 *
 * 🔴 **Only while it holds the stored number.** Typed over, it is a plain field with a heavier
 * `foreground` border (a width cue that survives forced colours): a number that is not saved must
 * never wear the logged look (invariant 16).
 */
export const LOGGED_FIELD_CLASS = `${TINT_CLASS} ${LOGGED_CARD_CLASS} ${FIELD_FOCUS_CLASS}`;
export const CHANGED_FIELD_CLASS = `bg-background border-2 border-foreground ${FIELD_FOCUS_CLASS}`;
/** A button on the tint (Undo, the Change's ✕, "+ Add set"): the ✓'s outline, so the row's controls focus alike. */
export { ON_TINT_BUTTON_FOCUS_CLASS } from '@/lib/constants';

/**
 * The ✓. In a `compact:` card it is 44 CSS px wide, the tap target's floor, not 2.75rem (88px at
 * 200% text), and keeps its height (chunk 3a L1-6).
 */
export const TICK_CLASS =
  'flex size-11 shrink-0 items-center justify-center rounded-lg border text-lg compact:w-[44px]';

/**
 * The item's name, prescription and notes. **What a row was logged against** (plan D7): on a day
 * that can still be logged the heading shows the live prescription and, when a logged row was
 * logged against another, says so; on a read-only day it shows what the rows were logged against.
 */
export function ItemHeading({
  item,
  label,
  onTint,
  nameRef,
}: {
  item: DayItem;
  label: string | null;
  onTint: boolean;
  /** Makes the name a focus target, for a card that hands focus to it. */
  nameRef?: Ref<HTMLHeadingElement>;
}) {
  const { readOnly } = useDay();
  const muted = secondaryText(onTint);
  const frozen = item.rows.find((r) => r.logged)?.logged?.prescribedText ?? null;
  const shown = readOnly && frozen !== null ? frozen : item.prescribedText;
  const against =
    !readOnly && item.prescriptionPublicId !== null
      ? item.rows.find((r) => r.logged && r.logged.prescribedText !== item.prescribedText)?.logged
          ?.prescribedText
      : undefined;
  return (
    <>
      {/* Wraps, as v12's card heading does: a long prescription goes under the name. */}
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h4
          ref={nameRef}
          tabIndex={nameRef ? -1 : undefined}
          className={cn('font-semibold', NAME_WRAP_CLASS, nameRef ? FOCUS_TARGET_CLASS : null)}
        >
          {label ? (
            <>
              <span className="bg-muted text-foreground mr-1 rounded px-1.5 py-0.5 text-xs font-medium">
                {label}
              </span>{' '}
            </>
          ) : null}
          {item.name}
        </h4>
        {shown ? <span className={cn('ml-auto text-sm', muted)}>{shown}</span> : null}
      </div>
      {/* The library's label for a movement learned with a coach present (D40, C32; FAM-1 12c-ii):
          under the name, at full contrast, as the picker shows it, on every day and in every row
          state. It informs and never gates the ✓. Outside the `<h4>`, so the heading's name stays
          the movement's (the rows are found by it). `card-foreground`: the text token on the tint
          too (`docs/design.md`, done-surface). */}
      {item.supervision ? (
        <p className="text-card-foreground mt-1 text-sm font-medium">
          {SUPERVISION_LABELS[item.supervision]}
        </p>
      ) : null}
      {item.notes ? (
        <p className={cn('mt-1 text-sm', muted, NAME_WRAP_CLASS)}>{item.notes}</p>
      ) : null}
      {item.prescriptionPublicId === null ? (
        <p className={cn('mt-1 text-sm', muted)}>{DAY_COPY.removed}</p>
      ) : null}
      {against !== undefined ? (
        <p className={cn('mt-1 text-sm', muted)}>{DAY_COPY.loggedAgainst(against)}</p>
      ) : null}
    </>
  );
}

/**
 * A button on a card that a refresh can take away (Undo, Reload, "+ Add set"). Its own component, so
 * its unmount says when it went while it held focus (`useGoneWithFocus`).
 */
export function CardButton({
  onGone,
  buttonRef,
  ...props
}: Omit<ComponentProps<typeof Button>, 'ref' | 'type'> & {
  onGone: () => void;
  buttonRef?: RefObject<HTMLButtonElement | null>;
}) {
  const own = useRef<HTMLButtonElement>(null);
  const ref = buttonRef ?? own;
  useGoneWithFocus(ref, onGone);
  return <Button {...props} ref={ref} type="button" />;
}

type TickProps = {
  r: ReturnType<typeof useRow>;
  change: RowChange;
  described: boolean;
  label: string;
  errorId: string;
  /** The item's other-unit note, when it shows (`rowUnitLine`). */
  unitNote?: UnitNote;
  tickRef: React.RefObject<HTMLButtonElement | null>;
  /** The ✓ went while it held focus: the row can no longer be written (`useControlGone`). */
  onGone: (control: GoneControl) => void;
};

/**
 * The ✓ of a row that can be written, or the static tick of one that cannot. `change` is the row's
 * Change (13b-ii), whose ✓ saves an open edit and never un-ticks one (`use-change.ts`). `described`:
 * the row's line is showing (`hasRowStatus`), so the ✓ points at it.
 */
export function Tick(props: TickProps) {
  const { r } = props;
  if (r.canWrite) return <WritableTick {...props} />;
  if (!r.logged) return null;
  // Nothing to tap on a read-only row, so the tick is text-sized and the row stays compact.
  return (
    <span className="flex shrink-0 items-center justify-center text-lg">
      <span aria-hidden="true">✓</span>
      <span className="sr-only">{DAY_COPY.logged}</span>
    </span>
  );
}

/** The ✓ itself: one element through every state of a row that can be written. */
function WritableTick({
  r,
  change,
  described,
  label,
  errorId,
  unitNote,
  tickRef,
  onGone,
}: TickProps) {
  useGoneWithFocus(tickRef, () => onGone('tick'));
  // What the ✓ shows: logged, unless a number is typed over and not on its way (invariant 16; the
  // maintainer read a filled ✓ beside "Not saved yet" as "tap to save"). The fill, the forced-colours
  // border and `aria-pressed` all follow it, so a screen reader hears what is seen: pressing an
  // un-ticked ✓ records what is shown, which is what this press does (`use-change.ts`).
  const shownLogged = r.logged !== null && !change.unsaved;
  return (
    <button
      ref={tickRef}
      type="button"
      // Safari does not focus a tapped button, so its press is noted before the field's blur.
      onPointerDown={change.notePress}
      onKeyDown={(event) => {
        // A held Enter repeats the click: one press is one tap (PERF-3 PR 3, decided 2). Space
        // clicks on release, so it never repeats.
        if (event.repeat && event.key === 'Enter') return event.preventDefault();
        change.noteKey();
      }}
      // Focus the ✓ here, or a field the ✓ replaces would take focus with it to the page.
      onClick={(event) => {
        tickRef.current?.focus();
        void change.pressTick(event.timeStamp);
      }}
      // A tap before hydration is kept only where it would log the row (`lib/early-tap.ts`).
      {...{ [LOGS_ON_TAP_ATTRIBUTE]: r.logged === null ? '' : undefined }}
      aria-pressed={shownLogged}
      aria-label={DAY_COPY.logLabel(label)}
      // Dimmed only while a Change saves, when a tap is dropped; a tap during a ✓ or un-tick is
      // kept, so the ✓ stays usable then (PERF-3 PR 3, U4).
      aria-disabled={r.amending || undefined}
      aria-busy={r.pending || undefined}
      // "Saving…" is the ✓'s DESCRIPTION while it is sent: its name stays "Log …", which
      // `aria-label` sets and content cannot change (12c review).
      aria-describedby={
        [
          described ? errorId : null,
          r.pending ? `${errorId}-saving` : null,
          rowUnitLine(r, errorId, unitNote).id,
        ]
          .filter(Boolean)
          .join(' ') || undefined
      }
      className={cn(
        TICK_FOCUS_CLASS,
        TICK_CLASS,
        // No double-tap zoom on a phone, so two quick taps are two taps (decided 2).
        'touch-manipulation',
        // Ticked: the `done` fill carries the state (at least 3:1 against an un-ticked ✓), and
        // under forced colours, where fills vanish, a heavier border does. Un-ticked (or typed over,
        // not yet sent): a muted glyph, as v12's is.
        shownLogged
          ? 'bg-done text-done-foreground border-done forced-colors:border-4'
          : 'bg-background text-muted-foreground',
        // FAM-1 12c: a ✓ still being sent does not look saved. Dashes in the foreground colour,
        // so they show on the done fill as on an empty ✓ (a `done` dash on a `done` fill does
        // not); not a fade (a faded glyph fails contrast), and a border style forced colours keep.
        r.pending && 'border-foreground border-2 border-dashed',
        // Tapped before hydration: the same dashes and a dark glyph, never the fill (`globals.css`).
        'early-tap',
      )}
    >
      <span aria-hidden="true">✓</span>
      {r.pending ? (
        <span id={`${errorId}-saving`} className="sr-only">
          {SAVING_LABEL}
        </span>
      ) : null}
    </button>
  );
}

/** A row's message, with Reload when the page is out of date. Focus goes to the ✓ before it goes. */
export function RowMessage({
  r,
  errorId,
  tickRef,
  onGone,
}: {
  r: ReturnType<typeof useRow>;
  errorId: string;
  tickRef: React.RefObject<HTMLButtonElement | null>;
  onGone: () => void;
}) {
  if (!r.error) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p id={errorId} className="text-destructive text-sm">
        {r.error.message}
      </p>
      {r.error.reload ? (
        <CardButton
          variant="outline"
          size="sm"
          onGone={onGone}
          onClick={() => {
            tickRef.current?.focus();
            r.reload();
          }}
        >
          {DAY_COPY.reload}
        </CardButton>
      ) : null}
    </div>
  );
}

/**
 * Focus moves to a field when the number in it was refused, once the field is back on screen (it
 * is replaced by the value while a ✓ is in flight), so this runs after the commit.
 */
export function useFocusRefusedField(
  r: ReturnType<typeof useRow>,
  fields: React.RefObject<Partial<Record<RowField, HTMLInputElement | null>>>,
  first: RowField | undefined,
  rowId: string,
) {
  const invalid = r.error?.invalid === true;
  const field = r.error?.field ?? first;
  useEffect(() => {
    if (!invalid || !field) return;
    // Not away from another row: a ✓ kept from before hydration is refused with focus anywhere.
    const active = document.activeElement;
    if (active && active !== document.body && !inRow(active, rowId)) return;
    fields.current[field]?.focus();
  }, [invalid, field, r.error, fields, rowId]);
}

/** A number field of a row: its name, placeholder, and Enter as the ✓. */
/** A field's name ends with what it holds: the unit spoken (`pounds`), or `reps`. */
export function fieldSpoken(item: DayItem, field: RowField): string {
  return field === 'reps' ? DAY_COPY.reps.toLowerCase() : unitSpoken(item.unit!);
}

/** The attributes every number field of a row shares: a ✓'s field and a Change's alike. */
export function numberFieldProps(field: RowField, last: boolean) {
  return {
    type: 'text',
    inputMode: field === 'reps' ? 'numeric' : 'decimal',
    enterKeyHint: last ? 'done' : 'next',
    autoComplete: 'off',
  } as const;
}

/** Enter on a field before the row's last: the next field of the same table row ("next" on a phone). */
export function focusNextField(input: HTMLInputElement) {
  const row = input.closest('tr');
  const inputs = row ? [...row.querySelectorAll('input')] : [];
  inputs[inputs.indexOf(input) + 1]?.focus();
}

export function RowInput({
  r,
  item,
  field,
  name,
  errorId,
  unitNote,
  tickRef,
  inputRef,
  onGone,
  className,
  last = true,
}: {
  r: ReturnType<typeof useRow>;
  item: DayItem;
  field: RowField;
  name: string;
  errorId: string;
  /** The item's other-unit note, when it shows (`rowUnitLine`). */
  unitNote?: UnitNote;
  tickRef: React.RefObject<HTMLButtonElement | null>;
  inputRef: (el: HTMLInputElement | null) => void;
  /** This field went while it held focus (`useControlGone`). */
  onGone: (control: GoneControl) => void;
  className: string;
  /** The row's last field: the phone's key says "done" (Enter is the ✓); before it, "next". */
  last?: boolean;
}) {
  const invalid = r.error?.invalid === true && (r.error.field ?? field) === field;
  const spoken = fieldSpoken(item, field);
  const hintId = useId();
  const own = useRef<HTMLInputElement | null>(null);
  useGoneWithFocus(own, () => onGone('new'));
  // L4 (chunk 3a § L1-2): an empty reps field shows the copy an empty ✓ stores, muted, and says so to
  // a screen reader ("12 reps, as set 2", then the item's copy line). Gone once a number is typed.
  const copy = field === 'reps' && r.copy && r.text.reps.trim() === '' ? r.copy : null;
  return (
    <>
      <input
        ref={(el) => {
          own.current = el;
          inputRef(el);
        }}
        {...numberFieldProps(field, last)}
        value={r.text[field]}
        onChange={(e) => r.setText(field, e.target.value)}
        // Enter on the last field is the ✓. The field goes while the ✓ is in flight, so focus moves to
        // the ✓ first, as Reload's does; a refused number brings it back to the field. Enter on an
        // earlier field moves to the next one ("next" on a phone's keyboard).
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          if (!last) {
            e.preventDefault();
            focusNextField(e.currentTarget);
            return;
          }
          tickRef.current?.focus();
          void r.press(e.timeStamp);
        }}
        // The prescription's number: an empty ✓ logs it (plan D13). Not on a load that must be typed
        // again (H9), where an empty ✓ is refused: a placeholder there would look already filled in.
        placeholder={
          field === 'quantity' && r.mustTypeLoad ? undefined : placeholderOf(item, field, r.copy)
        }
        aria-label={DAY_COPY.fieldLabel(name, spoken)}
        aria-invalid={invalid || undefined}
        aria-describedby={
          [r.error ? errorId : null, rowUnitLine(r, errorId, unitNote).id, copy ? hintId : null]
            .filter(Boolean)
            .join(' ') || undefined
        }
        // The copy as a placeholder in the muted text colour, which meets AA on the card (U2-S3).
        className={cn(INPUT_CLASS, copy && 'placeholder:text-muted-foreground', className)}
      />
      {/* Read only through `aria-describedby`: hidden, so the cell does not say it twice. */}
      {copy ? (
        <span id={hintId} hidden>
          {DAY_COPY.repsHint(copy.reps, copy.set)}
        </span>
      ) : null}
    </>
  );
}

export function fieldHeader(item: DayItem, field: RowField): string {
  if (field === 'reps' || !item.unit) return DAY_COPY.reps;
  if (item.unit === 'sec') return DAY_COPY.secHeader;
  return item.unit === 'min' ? DAY_COPY.minHeader : unitSuffix(item.unit);
}

/**
 * What a row's other-unit explanation is (#688 follow-up; maintainer, 2026-11-19): **the item's note
 * under its heading** for a row logged in another unit while the note shows, or **the row's own
 * line** for a row un-ticked this visit (its copy differs) and, as a fallback, for a logged row when
 * there is no note (the page's data lags the row's own state on a first render, or the item's rows
 * are in two other units). `id` is what the ✓ and the fields point at; `own` says the row renders
 * its line. One rule for the rendering and the reference, so no description dangles.
 */
export function rowUnitLine(
  r: ReturnType<typeof useRow>,
  errorId: string,
  unitNote: UnitNote | undefined,
): { id: string | null; own: boolean } {
  if (!r.otherUnit) return { id: null, own: false };
  // Only a note that names THIS row's unit explains it (a distance can be logged in two units).
  if (!r.otherUnit.unticked && unitNote?.unit === r.otherUnit.from) {
    return { id: unitNote.id, own: false };
  }
  return { id: otherUnitLineId(errorId), own: true };
}

/**
 * The item's other unit for the note under its heading, **kept for the visit once seen**, as a set
 * row is (D20): an un-tick or a re-log in the new unit does not take the note away under a thumb
 * and move every row below it; a reload decides afresh.
 */
export function useOtherUnitNote(item: DayItem): Unit | null {
  const units = otherUnitsOf(item);
  const live = units.size === 1 ? [...units][0]! : null;
  const [held, setHeld] = useState(live);
  // A new single other unit replaces the held one; two at once mean no note (one sentence names one
  // unit, so each row keeps its own line). None keeps what was held, for the visit.
  if (live !== null && live !== held) setHeld(live);
  if (units.size > 1 && held !== null) setHeld(null);
  // Never a note that names the item's own unit: the workout changed back, nothing is "other" now.
  return held !== null && held !== item.unit ? held : null;
}

/** The item's other-unit note as the rows see it: its id, and the unit it names (`rowUnitLine`). */
export type UnitNote = { id: string; unit: Unit };

/**
 * The note under an item's heading for its rows logged in another unit (#688 follow-up): once per
 * exercise, the logged wording, `secondaryText` on the tint, not live. The rows' ✓ and fields point
 * at it (`rowUnitLine`).
 */
export function OtherUnitNote({
  item,
  from,
  id,
  onTint,
}: {
  item: DayItem;
  from: Unit;
  id: string;
  onTint: boolean;
}) {
  if (!item.unit) return null;
  return (
    <p id={id} className={cn('mt-1 text-sm', secondaryText(onTint))}>
      {DAY_COPY.otherUnit(unitSpoken(from), unitSpoken(item.unit), {
        noun: fixNoun(item),
        unticked: null,
      })}
    </p>
  );
}

/** The id of a row's other-unit line, from the row's message id (`OtherUnitLine`). */
export const otherUnitLineId = (errorId: string) => `${errorId}-unit`;

/**
 * 12d-iii (D44): why a row's load is text, on a row whose quantity was logged in another unit than
 * the item's now. Not a live region: it is there on arrival, and the ✓ and the reps field point at
 * it (`aria-describedby`) only while it shows. On the tint it takes the tint's secondary text.
 */
export function OtherUnitLine({
  r,
  item,
  errorId,
  unitNote,
  onTint,
}: {
  r: ReturnType<typeof useRow>;
  item: DayItem;
  errorId: string;
  /** The item's note, when it shows: a logged row in its unit points at it and shows no line. */
  unitNote?: UnitNote;
  onTint: boolean;
}) {
  if (!r.otherUnit || !rowUnitLine(r, errorId, unitNote).own) return null;
  const { from, to, unticked } = r.otherUnit;
  return (
    <p id={otherUnitLineId(errorId)} className={cn('text-sm', secondaryText(onTint))}>
      {DAY_COPY.otherUnit(unitSpoken(from), unitSpoken(to), { noun: fixNoun(item), unticked })}
    </p>
  );
}

/** What the other-unit line asks to have fixed: the load of a weight × reps row, else by its type. */
function fixNoun(item: DayItem): string {
  if (fieldsOf(item).includes('reps')) return DAY_COPY.otherUnitNoun.load;
  return item.trackingType === TRACKING_TYPE.distance
    ? DAY_COPY.otherUnitNoun.distance
    : DAY_COPY.otherUnitNoun.number;
}

/**
 * A quantity cell's text (12d-iii; plan U2.5): a load logged in another unit than its column's
 * shows its unit's code to the eye and says the unit's word to a screen reader, so "27.5 lb" under
 * a kg header is heard as "27.5 pounds". Any other cell is the bare text.
 */
export function QuantityCellText({
  item,
  values,
  text,
}: {
  item: DayItem;
  values: RowValues;
  text: string;
}) {
  const unit = otherUnitOf(item, values);
  const space = text.lastIndexOf(' ');
  // A plain count has no code to hide (`quantityText` writes the bare number).
  if (!unit || space < 0) return <>{text}</>;
  const quantity = text.slice(0, space);
  return (
    <>
      {quantity} <span aria-hidden="true">{unitSuffix(unit)}</span>
      <span className="sr-only">{unitSpoken(unit)}</span>
    </>
  );
}
