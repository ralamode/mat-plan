'use client';

import { type CheckProgramWeight, MAX_KEPT_PROGRAM_PAIRS, WEIGHT_OUTCOME } from '@mat-plan/shared';
import type { MouseEvent } from 'react';

import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { PENDING_CLASS } from '@/components/ui/pending-class';
import { NAME_WRAP_CLASS } from '@/lib/constants';
import { deviceToday } from '@/lib/date';
import { formatList } from '@/lib/i18n/plural';
import { cn } from '@/lib/utils';

import {
  farLastText,
  itemInWorkoutText,
  itemWeightText,
  noneForAllText,
  PUT_ON_COPY,
  WEIGHTS_CHECK_COPY,
  weightsSummaryText,
} from './builder-text';
import { holdRepeat, type useSureGrace } from './sure-grace';

type NamedAthlete = CheckProgramWeight['athletes'][number];
type FarAthlete = Extract<NamedAthlete, { outcome: typeof WEIGHT_OUTCOME.far }>;

const rowKey = (w: CheckProgramWeight) =>
  `${w.workoutPublicId} ${w.prescriptionClientId} ${w.slot}`;

/** The answer as the two lists. One entry is in both when it is far for one athlete and new to another. */
function split(weights: readonly CheckProgramWeight[]) {
  const far = weights.flatMap((weight) => {
    const athletes = weight.athletes.filter(
      (a): a is FarAthlete => a.outcome === WEIGHT_OUTCOME.far,
    );
    return athletes.length ? [{ weight, athletes }] : [];
  });
  const none = weights.flatMap((weight) => {
    const names = weight.athletes
      .filter((a) => a.outcome === WEIGHT_OUTCOME.no_history)
      .map((a) => a.name);
    return names.length ? [{ weight, names }] : [];
  });
  return { far, none };
}

/** The weights in `next` that are new or different from `before`, by their row. */
export function changedRows(
  before: readonly CheckProgramWeight[],
  next: readonly CheckProgramWeight[],
): ReadonlySet<string> {
  const was = new Map(before.map((w) => [rowKey(w), JSON.stringify(w)]));
  return new Set(next.filter((w) => was.get(rowKey(w)) !== JSON.stringify(w)).map(rowKey));
}

/** More weight and athlete pairs than one request may keep (`MAX_KEPT_PROGRAM_PAIRS`). */
export const tooManyToKeep = (weights: readonly CheckProgramWeight[]) =>
  weights.reduce((pairs, w) => pairs + w.athletes.length, 0) > MAX_KEPT_PROGRAM_PAIRS;

/** The line above the buttons, for these weights. */
export function summaryOf(weights: readonly CheckProgramWeight[]): string {
  const { far, none } = split(weights);
  const athletes = new Map(
    far.flatMap((f) => f.athletes.map((a) => [a.profilePublicId, a.name] as const)),
  );
  return weightsSummaryText([...athletes.values()], far.length, none.length);
}

/**
 * **The weights to check before someone starts** (chunk 9 plan P9; P10's Restore reuses it): those
 * far above an athlete's last, then those with nothing to compare with. Far first, whatever the
 * answer's order: one mistyped number must not sit under fifteen a new athlete simply hasn't lifted.
 *
 * It says which workout holds each number, because that is where it is changed. It never suggests,
 * changes or lowers one. Shown only after an answer in this browser, so its today is the device's.
 */
export function WeightsToCheck({
  weights,
  changed,
}: {
  weights: readonly CheckProgramWeight[];
  /** Rows new or different since the last list (`changedRows`), marked in words. */
  changed: ReadonlySet<string>;
}) {
  const today = deviceToday();
  const { far, none } = split(weights);
  // The same athletes on every line are named once, over the list.
  const sameNames = none.every((n) => n.names.join('\n') === none[0]!.names.join('\n'));
  const workouts = [...new Map(none.map((n) => [n.weight.workoutPublicId, n.weight])).values()];
  const mark = (w: CheckProgramWeight) =>
    changed.has(rowKey(w)) ? (
      <span className="text-muted-foreground font-normal"> · {WEIGHTS_CHECK_COPY.changed}</span>
    ) : null;

  return (
    <div className={cn('flex flex-col gap-4 text-sm', NAME_WRAP_CLASS)}>
      {far.length ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-base font-semibold">{WEIGHTS_CHECK_COPY.farHeading}</h3>
          <ul className="flex flex-col gap-3">
            {far.map(({ weight, athletes }) => (
              <li key={rowKey(weight)}>
                <p className="font-medium">
                  {itemInWorkoutText(
                    weight.workoutName,
                    itemWeightText(weight.itemName, weight.value, weight.unit),
                  )}
                  {mark(weight)}
                </p>
                <ul>
                  {athletes.map((athlete) => (
                    <li key={athlete.profilePublicId}>
                      {farLastText(athlete, weight.unit, today)}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {none.length ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-base font-semibold">{WEIGHTS_CHECK_COPY.noneHeading}</h3>
          <p>{sameNames ? noneForAllText(none[0]!.names) : WEIGHTS_CHECK_COPY.noneIntro}</p>
          {workouts.map((workout) => (
            <div key={workout.workoutPublicId} className="flex flex-col gap-1">
              <h4 className="font-medium">{workout.workoutName}</h4>
              <ul className="flex flex-col gap-1">
                {none
                  .filter((n) => n.weight.workoutPublicId === workout.workoutPublicId)
                  .map(({ weight, names }) => (
                    <li key={rowKey(weight)}>
                      {itemWeightText(weight.itemName, weight.value, weight.unit)}
                      {mark(weight)}
                      {sameNames ? null : (
                        <span className="text-muted-foreground block">{formatList(names)}</span>
                      )}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}

/**
 * The check's footer: what to know before starting, then "Go back" and "Start with these weights",
 * stacked and both outline (a load that reaches a child is never the filled default). A tap on
 * either inside the grace is the double tap that opened the check, and a held Enter is held back.
 */
export function WeightsCheckFooter({
  weights,
  message,
  pending,
  grace,
  onBack,
  onStart,
  id,
}: {
  weights: readonly CheckProgramWeight[];
  /** A failed send, seen and heard. */
  message: string;
  pending: boolean;
  grace: ReturnType<typeof useSureGrace>;
  onBack: () => void;
  onStart: () => void;
  id: string;
}) {
  const tooMany = tooManyToKeep(weights);
  const answer = (act: () => void, inactive: boolean) => (event: MouseEvent) => {
    if (inactive || grace.within(event.timeStamp)) return;
    act();
  };
  return (
    <div className="flex flex-col gap-2">
      <p id={`${id}-summary`} className={cn('text-sm font-medium', NAME_WRAP_CLASS)}>
        {tooMany ? WEIGHTS_CHECK_COPY.tooMany : summaryOf(weights)}
      </p>
      <Announcer
        id={`${id}-message`}
        message={message}
        className={cn('text-sm font-medium', message ? 'min-h-5' : 'h-0')}
      />
      <Button
        type="button"
        variant="outline"
        size="lg"
        className={cn('w-full text-base', PENDING_CLASS)}
        aria-disabled={pending || undefined}
        onKeyDown={holdRepeat}
        onClick={answer(onBack, pending)}
      >
        {WEIGHTS_CHECK_COPY.goBack}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className={cn('w-full text-base', PENDING_CLASS)}
        aria-disabled={pending || tooMany || undefined}
        aria-describedby={`${id}-summary ${id}-message`}
        onKeyDown={holdRepeat}
        onClick={answer(onStart, pending || tooMany)}
      >
        {pending ? PUT_ON_COPY.startPending : WEIGHTS_CHECK_COPY.startWith}
      </Button>
    </div>
  );
}
