'use client';

import { MONDAY_FIRST, slotLabelSchema, type ProgramView, type Weekday } from '@mat-plan/shared';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '@/components/ui/button';
import { INPUT_CLASS } from '@/lib/constants';

import {
  addOnLabel,
  alreadyOnText,
  BUILDER_COPY,
  dayIsFull,
  PENDING_CLASS,
  WEEK_COPY,
} from '../builder-text';
import { FieldLabel } from '@/components/ui/field-label';
import { focusField, ignoreSameTap, isSameTap } from '@/components/ui/use-attempt';
import { DaysLabelFields, firstOpenDay } from './days-label-fields';
import { daysWith, type Slot, type Week } from './week-draft';

/** The workout select's id on a day: the editor focuses it in the tap that opens the form. */
const addFormId = (day: Weekday) => `week-add-${day}`;
export const addWorkoutId = (day: Weekday) => `${addFormId(day)}-workout`;

/**
 * "+ Add" on a day, opened under it (FAM-1 step 10; the prototype's inline form): a workout, an
 * optional label, the days it goes on.
 *
 * - **The workout has no default** unless exactly one workout is not on this day yet: the first in
 *   the list is usually on every day already (Daily Five), and Add would then do nothing.
 * - Workouts already on this day say so in the list.
 * - Add is inactive until a workout is chosen. With no new day ticked, it says so under the days and
 *   focuses the first that can be: from the label, a phone's keyboard could cover the message.
 */
export function AddForm({
  day,
  workouts,
  week,
  openedAt,
  onAdd,
  onCancel,
  onTap,
}: {
  day: Weekday;
  workouts: ProgramView['workouts'];
  week: Week;
  /** The "+ Add" tap that opened the form: a double tap's second half is not an answer to it. */
  openedAt: number | undefined;
  onAdd: (slot: Slot, days: Weekday[]) => void;
  onCancel: () => void;
  /** Add (refused too: the page scrolls to the field) or Cancel, with its time. Not Escape. */
  onTap: (at: number) => void;
}) {
  const onThisDay = new Set(week[day].map((slot) => slot.workoutPublicId));
  const free = workouts.filter((w) => !onThisDay.has(w.workoutPublicId));
  const [workout, setWorkout] = useState(free.length === 1 ? free[0]!.workoutPublicId : '');
  const [label, setLabel] = useState('');
  const [days, setDays] = useState<Set<Weekday>>(() => new Set([day]));
  const [error, setError] = useState<string | null>(null);
  const [workoutError, setWorkoutError] = useState<string | null>(null);
  const [labelError, setLabelError] = useState<string | null>(null);
  // Until a field changes, a tap in the form can be the one that opened it, repeated.
  const openingTap = useRef(openedAt);
  const daysRef = useRef<HTMLFieldSetElement>(null);
  const hasIt = workout ? daysWith(week, workout) : new Set<Weekday>();
  // A full day can't be ticked (7b-i).
  const full = new Set(MONDAY_FIRST.filter((d) => dayIsFull(week[d].length)));
  // Every ticked day, the "has it" ones included: they are skipped and the message says so.
  // A day that filled while the form was open is not sent (its checkbox is inactive by now).
  const ticked = [...new Set([...days, ...hasIt])].filter((d) => hasIt.has(d) || !full.has(d));
  const fresh = ticked.filter((d) => !hasIt.has(d));
  const prefix = addFormId(day);
  const workoutErrorId = `${addWorkoutId(day)}-error`;

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border p-3"
      aria-label={addOnLabel(day)}
      onSubmit={(event) => {
        event.preventDefault();
        if (isSameTap(openingTap.current, event.timeStamp)) return;
        onTap(event.timeStamp);
        if (!workout) {
          setWorkoutError(WEEK_COPY.chooseWorkout);
          return focusField(document.getElementById(addWorkoutId(day)));
        }
        // The endpoint's own rule, so a label it would refuse never costs the week.
        const parsed = slotLabelSchema.safeParse(label);
        if (!parsed.success) {
          setLabelError(WEEK_COPY.labelInvalid);
          return focusField(document.getElementById(`${prefix}-label`));
        }
        if (!fresh.length) {
          // Taken away first, so the same refusal again is a new alert and is heard again.
          flushSync(() => setError(null));
          flushSync(() => setError(WEEK_COPY.pickADay));
          return focusField(firstOpenDay(daysRef.current));
        }
        onAdd({ workoutPublicId: workout, label: parsed.data }, ticked);
      }}
      onClickCapture={(event) => ignoreSameTap(openingTap.current, event)}
      onChange={() => {
        openingTap.current = undefined;
      }}
      onKeyDown={(event) => {
        // Enter on a day submits too, so a held one would repeat the refusal that moved focus there.
        if (event.key === 'Enter' && event.repeat) event.preventDefault();
        if (event.key === 'Escape') {
          event.preventDefault();
          onCancel();
        }
      }}
    >
      <div className="flex flex-col gap-1">
        <FieldLabel htmlFor={addWorkoutId(day)}>{WEEK_COPY.workout}</FieldLabel>
        <select
          id={addWorkoutId(day)}
          value={workout}
          onChange={(event) => {
            setWorkout(event.target.value);
            setError(null);
            setWorkoutError(null);
          }}
          aria-invalid={workoutError ? true : undefined}
          aria-describedby={workoutError ? workoutErrorId : undefined}
          className={`${INPUT_CLASS} w-full min-w-0`}
        >
          <option value="" disabled>
            {WEEK_COPY.chooseWorkout}
          </option>
          {workouts.map((w) => (
            <option key={w.workoutPublicId} value={w.workoutPublicId}>
              {onThisDay.has(w.workoutPublicId) ? alreadyOnText(w.name, day) : w.name}
            </option>
          ))}
        </select>
        {workoutError ? (
          <p id={workoutErrorId} className="text-destructive text-sm">
            {workoutError}
          </p>
        ) : null}
      </div>
      <DaysLabelFields
        idPrefix={prefix}
        label={label}
        onLabel={(next) => {
          setLabel(next);
          setLabelError(null);
        }}
        labelError={labelError}
        days={days}
        onDays={(next) => {
          setDays(next);
          setError(null);
        }}
        hasIt={hasIt}
        full={full}
        daysError={error}
        daysRef={daysRef}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={(event) => {
            onTap(event.timeStamp);
            onCancel();
          }}
        >
          {BUILDER_COPY.cancel}
        </Button>
        <Button type="submit" className={PENDING_CLASS} aria-disabled={!workout || undefined}>
          {WEEK_COPY.addButton}
        </Button>
      </div>
    </form>
  );
}
