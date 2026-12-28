'use client';

import {
  MONDAY_FIRST,
  SLOT_LABEL_MAX,
  SLOT_LABEL_SUGGESTIONS,
  type Weekday,
} from '@mat-plan/shared';

import type { ReactNode, Ref } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { dayFullLabel, hasItLabel, WEEK_COPY } from '../builder-text';
import { DAYS_COPY } from '../move-copy';
import { weekdayName } from '@/lib/date';
import { NameField } from '@/components/ui/name-field';
import { PENDING_CLASS } from '@/components/ui/pending-class';

/**
 * A slot's label and the days it goes on (FAM-1 step 10's add form; step 10b's Copy dialog takes
 * the same fields, so the two cannot drift).
 *
 * - **Days are checkboxes in four columns**, 44px tall: seven in one row would leave 43px each at
 *   360px. Fewer columns at large text (`DaysFieldset`). Each is named by the full weekday; the
 *   visible text is the short one.
 * - **A day that already has the workout is shown ticked and inactive**, with "has it": the
 *   once-a-day rule is visible before the tap, and the skip message is only the backstop.
 * - **A full day (`MAX_DAY_SLOTS`) is shown unticked and inactive**, with "full" (7b-i), the same
 *   way: a full day cannot be picked, so no save is refused for it.
 */
export function DaysLabelFields({
  idPrefix,
  label,
  onLabel,
  days,
  onDays,
  hasIt,
  full,
  daysError,
  labelError,
  daysRef,
}: {
  idPrefix: string;
  label: string;
  onLabel: (label: string) => void;
  days: ReadonlySet<Weekday>;
  onDays: (days: Set<Weekday>) => void;
  /** Days that already have the chosen workout. */
  hasIt: ReadonlySet<Weekday>;
  /** Days that hold `MAX_DAY_SLOTS` workouts already. */
  full?: ReadonlySet<Weekday>;
  /** A refusal of the days ("Pick at least one day."), said in the fieldset. */
  daysError: string | null;
  /** A refusal of the label (not one line of plain text), said on the field. */
  labelError: string | null;
  /** The days' fieldset, so the form can focus a day after refusing them (`firstOpenDay`). */
  daysRef: Ref<HTMLFieldSetElement>;
}) {
  return (
    <>
      <SlotLabelField id={`${idPrefix}-label`} label={label} onLabel={onLabel} error={labelError} />
      <DaysFieldset
        idPrefix={idPrefix}
        days={days}
        onDays={onDays}
        hasIt={hasIt}
        full={full}
        error={daysError}
        announce
        fieldsetRef={daysRef}
        legend={WEEK_COPY.days}
        hint={WEEK_COPY.oncePerDay}
      />
    </>
  );
}

/** The first day that can still be ticked; the first day when none can. */
export function firstOpenDay(fieldset: HTMLFieldSetElement | null) {
  return (
    fieldset?.querySelector<HTMLInputElement>('input:not([aria-disabled])') ??
    fieldset?.querySelector<HTMLInputElement>('input')
  );
}

/**
 * The days, Monday first, in four 44px-tall columns. The week editor's add form says the once-a-day
 * rule under them; 10b's Copy dialog asks for optional days and says nothing (a new copy has no day
 * that "has it").
 *
 * - **Fewer columns when the grid is narrow** (a container query on its own width): three below
 *   12.5rem, two below 9.25rem, so a day is never narrower than 2.75rem (44px), the room "Wed" and
 *   "has it" need inside the padding at 200% text. Four need 4 × 2.75 + 3 gaps × 0.5 = 12.5rem;
 *   three need 9.25rem. Without it, 200% text on a 360px phone (a 148px grid) left each day ~31px
 *   and "Wed" ran over the box. Below 9.25rem both queries match and two columns win: Tailwind
 *   emits `@max-*` container rules widest first, whatever the class order.
 */
export function DaysFieldset({
  idPrefix,
  days,
  onDays,
  hasIt = new Set(),
  full = new Set(),
  rest = new Set(),
  dayLabel = weekdayName,
  restLabel,
  locked = false,
  error = null,
  announce = false,
  legend,
  hint,
  fieldsetRef,
  children,
}: {
  idPrefix: string;
  days: ReadonlySet<Weekday>;
  onDays: (days: Set<Weekday>) => void;
  hasIt?: ReadonlySet<Weekday>;
  /** Days that cannot take another workout: unticked and inactive, with "full". */
  full?: ReadonlySet<Weekday>;
  /**
   * Days with nothing to choose them for (Put on: the program has no workout that day; spec P1):
   * unticked and inactive, with "rest", and named by `restLabel`.
   */
  rest?: ReadonlySet<Weekday>;
  /** An open day's name, as its checkbox is read (Put on: the day and its workouts; UX S5). */
  dayLabel?: (day: Weekday) => string;
  /** A rest day's name; required with `rest`. */
  restLabel?: (day: Weekday) => string;
  /**
   * While a save is in flight: every day keeps its tick, name and focus, and a tap does nothing.
   * Not one of the inactive kinds above, which say why a day can't be picked.
   */
  locked?: boolean;
  error?: string | null;
  /**
   * Says `error` as an alert, for a form that says it nowhere else. Focus on a day is not enough:
   * the error describes the fieldset, which not every screen reader reads with the day.
   */
  announce?: boolean;
  legend: ReactNode;
  /** Under the days; `null` for none. A refusal (`error`) takes its place. */
  hint: string | null;
  /** The fieldset, so a caller can focus its first open day after a refusal (UX S3). */
  fieldsetRef?: Ref<HTMLFieldSetElement>;
  /** More under the days, inside the fieldset (Put on's picked days, its shortcut). */
  children?: ReactNode;
}) {
  const daysHintId = `${idPrefix}-days-hint`;
  const said = error ?? hint;
  return (
    <fieldset
      ref={fieldsetRef}
      className="flex flex-col gap-2"
      aria-describedby={said ? daysHintId : undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="@container">
        <div className="grid grid-cols-4 gap-2 @max-[12.5rem]:grid-cols-3 @max-[9.25rem]:grid-cols-2">
          {MONDAY_FIRST.map((day) => {
            const has = hasIt.has(day);
            // "Has it" wins: a full day that already has the workout is skipped, not refused.
            const isFull = !has && full.has(day);
            const isRest = !has && !isFull && rest.has(day);
            const inactive = has || isFull || isRest;
            const checked = has || (!isFull && !isRest && days.has(day));
            return (
              <label
                key={day}
                // Stacked: at 360px a column is ~70px, too narrow for a box, "Wed" and "has it"
                // side by side.
                className={cn(
                  'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1 text-sm',
                  inactive && 'text-muted-foreground',
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  aria-disabled={inactive || locked || undefined}
                  aria-label={
                    has
                      ? hasItLabel(day)
                      : isFull
                        ? dayFullLabel(day)
                        : isRest && restLabel
                          ? restLabel(day)
                          : dayLabel(day)
                  }
                  onChange={() => {
                    if (inactive || locked) return;
                    const next = new Set(days);
                    if (next.has(day)) next.delete(day);
                    else next.add(day);
                    onDays(next);
                  }}
                  // Dimmed, so a day that has it does not look like one the person ticked.
                  className="size-4 aria-disabled:opacity-50"
                />
                <span aria-hidden className="text-center whitespace-nowrap">
                  {weekdayName(day, 'short')}
                  {inactive ? (
                    <span className="block text-xs">
                      {has ? WEEK_COPY.hasIt : isFull ? WEEK_COPY.full : DAYS_COPY.rest}
                    </span>
                  ) : null}
                </span>
              </label>
            );
          })}
        </div>
      </div>
      {said ? (
        <p
          // A refusal is a new node, never the hint's reworded: an alert is read when it appears.
          key={error ? 'error' : 'hint'}
          id={daysHintId}
          role={error && announce ? 'alert' : undefined}
          className={error ? 'text-destructive text-sm' : 'text-muted-foreground text-sm'}
        >
          {said}
        </p>
      ) : null}
      {children}
    </fieldset>
  );
}

/**
 * A slot's label: the field and its suggestions. The add form, 10b's Copy dialog and the label
 * editor all take this one, so the field cannot drift between them. Enter submits the first two and
 * saves in the label editor (its own key handler), so a phone's key says `go` in all three.
 */
export function SlotLabelField({
  id,
  label,
  onLabel,
  error,
  hint = WEEK_COPY.labelHint,
  locked = false,
}: {
  id: string;
  /** Under the field: the week's "use ↑ ↓" by default; the Copy dialog has no arrows. */
  hint?: string;
  label: string;
  onLabel: (label: string) => void;
  error: string | null;
  /** While a save is in flight: the field and its suggestions keep their value and focus. */
  locked?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <NameField
        id={id}
        label={WEEK_COPY.label}
        hint={hint}
        value={label}
        max={SLOT_LABEL_MAX}
        enterKeyHint="go"
        placeholder={WEEK_COPY.labelPlaceholder}
        onChange={onLabel}
        error={error}
        readOnly={locked}
        optional
      />
      <LabelSuggestions label={label} onLabel={onLabel} locked={locked} />
    </div>
  );
}

/**
 * The suggestion that is the label now: a 2px edge and a fill, and under forced colours, which drop
 * both, an underline. None changes the button's width. Not the filled button's look: Save is below.
 * Applied by a condition, not `aria-pressed:`, which the outline button's `dark:` classes would beat.
 */
const CHOSEN_CLASS =
  'border-foreground bg-muted inset-ring-1 inset-ring-foreground dark:border-foreground dark:bg-muted dark:hover:bg-muted aria-disabled:hover:bg-muted dark:aria-disabled:hover:bg-muted forced-colors:underline';

/**
 * The label's suggestions, as buttons that fill the field (a `<datalist>` barely shows on iOS); a
 * pressed one clears it. The add form and the label editor both offer them (plan D8).
 */
export function LabelSuggestions({
  label,
  onLabel,
  locked = false,
}: {
  label: string;
  onLabel: (label: string) => void;
  locked?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {SLOT_LABEL_SUGGESTIONS.map((suggestion) => (
        <Button
          key={suggestion}
          type="button"
          variant="outline"
          className={cn('min-w-11', PENDING_CLASS, label === suggestion && CHOSEN_CLASS)}
          aria-pressed={label === suggestion}
          aria-disabled={locked || undefined}
          onClick={() => {
            if (!locked) onLabel(label === suggestion ? '' : suggestion);
          }}
        >
          {suggestion}
        </Button>
      ))}
    </div>
  );
}
