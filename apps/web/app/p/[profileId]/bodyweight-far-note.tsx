'use client';

import {
  BODYWEIGHT_BOUNDS,
  BODYWEIGHT_SOFT_CHANGE,
  BODYWEIGHT_UNITS,
  type BodyweightUnit,
  parseTypedWeight,
  SURE_GRACE_MS,
} from '@mat-plan/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { WEIGH_IN_COPY } from '@/components/day/weigh-in-copy';
import { formatValueUnit } from '@/lib/entries/format-value-unit';

import { tenthsBetween } from './bodyweight-change';
import { TickedCopy } from './log-tick';

/**
 * **The note before a far weigh-in is saved** (BETA1-G1 3a, L2-2; spec L13; the prototype's
 * `bw-log`, `index.html:13739-13787`). A ✓ on a weight more than `BODYWEIGHT_SOFT_CHANGE` from the
 * last weigh-in stores nothing and asks: "Check the number: 77.9 lb is 7 lb from Tuesday’s weigh-in,
 * 70.9 lb." with "Fix the number" and "Save 77.9 lb".
 *
 * 🔴 **The screen's alone** (board `lane/day-page/3a-plan-answers` Q1; ADR 0010 rule 2, spec
 * § Delta 2: a soft note never becomes a late refusal). The server never re-checks it, so the ✓ that
 * stores calls the same action as any other ✓. Nothing here may refuse on the server's behalf.
 *
 * Its rules, each the prototype's:
 * - **Tied to its number.** Typing or a unit change clears it; the next ✓ judges the new value.
 * - **The grace is the ✓'s only.** A ✓ within `SURE_GRACE_MS` of the note is ignored (a double tap
 *   is not an answer); a later ✓ on the same value stores it. "Save N lb" stores at once (Q6).
 * - **"Did you mean kg?"** is added when the number is near the reference in the other unit and
 *   plausible there.
 * - **No percentage, for anyone** (L17, `weigh-in-copy.ts`): the prototype's "(9.8%)" is dropped.
 *
 * L2-3 runs the same hook and element on Change (R7), never a second copy.
 */

/** The weigh-in a far weight is measured from: the last one in the same slot, before the day. */
export type WeighInReference = {
  value: number;
  unit: BodyweightUnit;
  /**
   * The reference in both units, converted on the server (`weighInReference`,
   * `bodyweight-section.tsx`), so the conversion constant stays off the client. The 8% is measured
   * in the unit typed, as the prototype's `inUnit` does.
   */
  inUnit: Record<BodyweightUnit, number>;
  /** Its day as the note says it, `noteWhen`'s: "Tuesday’s", "Nov 3’s" or "the Nov 3, 2025". */
  when: string;
  /**
   * Its day (`YYYY-MM-DD`), which the ✓'s announcement measures the change line from (L2-1,
   * `weighInChange`), the same weigh-in the logged row then shows it against.
   */
  day: string;
};

/** What the note says, and the value it was judged on. */
export type FarWeighIn = {
  /** The value and unit judged: a ✓ on the same one after the note stores it. */
  key: string;
  check: string;
  /** The other unit, when the number fits there (`WEIGH_IN_COPY.otherUnit`); else `null`. */
  otherUnit: BodyweightUnit | null;
  save: string;
};

/**
 * Below a thousandth of a thousandth: a typed weight has at most `QUANTITY_DECIMALS` (3) places, so
 * a real difference is never this small, and a float's error always is.
 */
const FLOAT_SLACK = 1e-6;

/**
 * Whether `v` is more than `BODYWEIGHT_SOFT_CHANGE` from `ref`, strictly: 8% exactly is not far
 * (spec K8). With the slack, so 80 → 86.4, whose difference a float makes 6.400000000000006, is
 * exactly 8% as it reads, not 8% and a hair.
 */
const isFar = (v: number, ref: number) =>
  Math.abs(v - ref) - BODYWEIGHT_SOFT_CHANGE * ref > FLOAT_SLACK;

/**
 * The note a typed weight earns against its reference, or `null` when it earns none. A value the
 * field cannot parse, or one outside `BODYWEIGHT_BOUNDS`, earns none: the server's own refusal
 * answers it, and a note would only stand in front of that.
 */
export function judgeWeighIn(
  typed: string,
  unit: BodyweightUnit,
  ref: WeighInReference,
): FarWeighIn | null {
  const v = parseTypedWeight(typed);
  if (v === null) return null;
  const inBounds = (u: BodyweightUnit) =>
    v >= BODYWEIGHT_BOUNDS[u].min && v <= BODYWEIGHT_BOUNDS[u].max;
  if (!inBounds(unit) || !isFar(v, ref.inUnit[unit])) return null;

  const other = BODYWEIGHT_UNITS.find((u) => u !== unit)!;
  const meant = inBounds(other) && !isFar(v, ref.inUnit[other]);
  const value = formatValueUnit(v, unit);
  return {
    key: `${v}|${unit}`,
    check: WEIGH_IN_COPY.checkNumber(
      value,
      // The change line's rounding, so the note and the line after the save give one tenth.
      formatValueUnit(Math.abs(tenthsBetween(v, ref.inUnit[unit])), unit),
      WEIGH_IN_COPY.refDay(ref.when, formatValueUnit(ref.value, ref.unit)),
    ),
    otherUnit: meant ? other : null,
    save: WEIGH_IN_COPY.saveValue(value),
  };
}

/**
 * The note's state for one weigh-in field. `holds` is asked on each ✓ and answers whether that ✓
 * must store nothing. `clear` (typing, a unit change, Fix) forgets the answer too; `dismiss` (once a
 * save's result is back) hides the note but keeps it, so a ✓ that retries a refused save on the
 * same number stores without asking again: the person already said it is right (L13).
 */
export function useFarWeighIn(reference: WeighInReference | null) {
  const [note, setNote] = useState<(FarWeighIn & { at: number }) | null>(null);
  /** The value the shown (or last shown) note was about: its ✓ after the grace stores. */
  const warned = useRef<string | null>(null);

  const clear = () => {
    warned.current = null;
    setNote(null);
  };
  /** Stable, so the form's action wrapper can call it after an `await`. */
  const dismiss = useCallback(() => setNote(null), []);

  const holds = (typed: string, unit: BodyweightUnit): boolean => {
    if (note && Date.now() - note.at < SURE_GRACE_MS) return true;
    const far = reference ? judgeWeighIn(typed, unit, reference) : null;
    if (far && warned.current !== far.key) {
      warned.current = far.key;
      setNote({ ...far, at: Date.now() });
      return true;
    }
    // Stores: a far value keeps its answer (`dismiss`); a near one has none to keep.
    if (far) dismiss();
    else clear();
    return false;
  };

  return { note, holds, clear, dismiss };
}

/**
 * The "Save N lb" button's marker: the form lets its submit through without asking again. The note
 * stays mounted while that save is in flight, so focus stays on Save until the result moves it.
 * A browser without `SubmitEvent.submitter` (iOS Safari before 15.4) treats Save as a ✓: ignored
 * inside the grace, stored after it. It degrades to the ✓'s rule, never to a lost answer.
 */
export const FAR_SAVE_ATTR = 'data-far-save';

/**
 * The note itself, inside the weigh-in's `<form>`. A question, not an error: the page's muted
 * surface, never the destructive colour, no `aria-invalid`, and no `role="alert"`. It takes focus
 * when it shows, and the live region stays quiet (L16). "Fix the number" is `type="button"` (a
 * default button here would submit the far number) and comes first; "Save N lb" submits the form.
 * Both are full width and stacked, so neither overflows at 320 px with 200% text.
 *
 * **While Save's request is in flight both are inert** (`aria-disabled`, never `disabled`, which
 * could move focus off the Save that holds it): a second tap sends nothing, and Fix cannot promise
 * "nothing saved" about a save already on its way.
 */
export function FarWeighInNote({
  note,
  textId,
  tickLabel,
  pending,
  onFix,
}: {
  note: FarWeighIn;
  /** The text's id: it names the group and describes the field. */
  textId: string;
  /** The ✓'s accessible name, read in place of the glyph in "Did you mean kg? … then ✓." */
  tickLabel: string;
  /** The form's save is in flight: Save is busy, and neither button acts. */
  pending: boolean;
  onFix: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Mounted only by a ✓ that asked, so taking focus here is always the answer to a tap.
  useEffect(() => ref.current?.focus(), []);

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={-1}
      aria-labelledby={textId}
      className="bg-muted focus-visible:ring-ring flex flex-col gap-2 rounded-lg px-3 py-2.5 outline-none focus-visible:ring-3"
    >
      <p id={textId} className="text-sm [overflow-wrap:anywhere]">
        {note.check}
        {note.otherUnit ? (
          <>
            {' '}
            <TickedCopy text={WEIGH_IN_COPY.otherUnit(note.otherUnit)} buttonLabel={tickLabel} />
          </>
        ) : null}
      </p>
      <Button
        type="button"
        variant="outline"
        className="h-auto min-h-11 w-full whitespace-normal"
        aria-disabled={pending || undefined}
        onClick={() => {
          if (!pending) onFix();
        }}
      >
        {WEIGH_IN_COPY.fixNumber}
      </Button>
      <Button
        type="submit"
        className="h-auto min-h-11 w-full whitespace-normal"
        aria-disabled={pending || undefined}
        aria-busy={pending || undefined}
        {...{ [FAR_SAVE_ATTR]: true }}
      >
        {note.save}
      </Button>
    </div>
  );
}
