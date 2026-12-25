'use client';

import type { CheckProgramWeight } from '@mat-plan/shared';
import {
  MAX_KEPT_PROGRAM_PAIRS,
  MAX_KEPT_PROGRAM_WEIGHTS,
  WEIGHT_OUTCOME,
} from '@mat-plan/shared/values';
import { useState, type MouseEvent } from 'react';

import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { PENDING_CLASS } from '@/components/ui/pending-class';
import { NAME_WRAP_CLASS, WRAP_BUTTON_CLASS } from '@/lib/constants';
import { formatList } from '@/lib/i18n/plural';
import { deviceToday } from '@/lib/local-day';
import { cn } from '@/lib/utils';

import { holdRepeat, type useSureGrace } from './sure-grace';
import {
  farLastText,
  itemInWorkoutText,
  itemWeightText,
  noneForAllText,
  WEIGHTS_CHECK_COPY,
  weightsSummaryText,
} from './weights-check-text';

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

/**
 * More than one request may keep, by either limit the schema has. For one athlete on many programs
 * the count of weights is the one that is reached: a pair is an athlete's own weight there.
 */
export const tooManyToKeep = (weights: readonly CheckProgramWeight[]) =>
  weights.length > MAX_KEPT_PROGRAM_WEIGHTS ||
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
 * **The weights to check before someone starts** (chunk 9 plan P9 and P10: Put on and Restore): those
 * far above an athlete's last, then those with nothing to compare with. Far first, whatever the
 * answer's order: one mistyped number must not sit under fifteen a new athlete simply hasn't lifted.
 *
 * It says which workout holds each number, because that is where it is changed. It never suggests,
 * changes or lowers one.
 */
export function WeightsToCheck({
  weights,
  changed,
  today = deviceToday(),
  heading: Heading = 'h3',
  namePrograms = false,
}: {
  weights: readonly CheckProgramWeight[];
  /** Rows new or different since the last list (`changedRows`), marked in words. */
  changed: ReadonlySet<string>;
  /** The device's day. Passed only by a screen the server can render, which can't know it. */
  today?: string;
  /** The level of the two lists' headings; a workout's is one below. */
  heading?: 'h3' | 'h4';
  /** Say which program each weight is in: Restore's can come from several. */
  namePrograms?: boolean;
}) {
  const WorkoutHeading = Heading === 'h3' ? 'h4' : 'h5';
  const placeOf = (w: CheckProgramWeight) =>
    namePrograms ? itemInWorkoutText(w.programName, w.workoutName) : w.workoutName;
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
          <Heading className="text-base font-semibold">{WEIGHTS_CHECK_COPY.farHeading}</Heading>
          <ul className="flex flex-col gap-3">
            {far.map(({ weight, athletes }) => (
              <li key={rowKey(weight)}>
                <p className="font-medium">
                  {namePrograms
                    ? itemWeightText(weight.itemName, weight.value, weight.unit)
                    : itemInWorkoutText(
                        weight.workoutName,
                        itemWeightText(weight.itemName, weight.value, weight.unit),
                      )}
                  {mark(weight)}
                </p>
                {/* Under the number, not before it: two long names would push it lines away. */}
                {namePrograms ? <p className="text-muted-foreground">{placeOf(weight)}</p> : null}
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
          <Heading className="text-base font-semibold">{WEIGHTS_CHECK_COPY.noneHeading}</Heading>
          <p>{sameNames ? noneForAllText(none[0]!.names) : WEIGHTS_CHECK_COPY.noneIntro}</p>
          {workouts.map((workout) => (
            <div key={workout.workoutPublicId} className="flex flex-col gap-1">
              <WorkoutHeading className="font-medium">{placeOf(workout)}</WorkoutHeading>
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
 * **The tick that lets these weights start**, last in the body, after the list. It stops an
 * accidental start: a slow second tap, past the grace, lands on "Start with these weights", which
 * sits where the button that opened the list was. With the tick, a start needs two different points
 * on the screen. It does not prove that anyone read the list, and its words don't claim it.
 *
 * 🔴 **A tick, or a tap on the inactive Start, moves nothing on screen**: no text appears or goes,
 * no scroll. If the buttons moved, one point could meet the box and then an active Start. So a tap
 * on the words focuses and ticks the box here, not through the browser: Chromium's own label tap
 * scrolls the box into view, which on a short screen put Start under the same finger.
 */
export function WeightsConfirm({
  confirmed,
  onConfirmed,
  pending,
  grace,
}: {
  confirmed: boolean;
  onConfirmed: (confirmed: boolean) => void;
  pending: boolean;
  grace: ReturnType<typeof useSureGrace>;
}) {
  return (
    <label
      className="flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-sm font-medium"
      onClick={(event) => {
        const box = event.currentTarget.control;
        if (!box || event.target === box) return;
        event.preventDefault();
        box.focus({ preventScroll: true });
        // This tap's own time: `click()` is stamped when it runs, late on a busy phone.
        if (!grace.within(event.timeStamp)) box.click();
      }}
    >
      <input
        type="checkbox"
        className="size-4 shrink-0 aria-disabled:opacity-50"
        checked={confirmed}
        aria-disabled={pending || undefined}
        onChange={(event) => {
          if (pending || grace.within(event.nativeEvent.timeStamp)) return;
          onConfirmed(event.target.checked);
        }}
      />
      <span className={cn('min-w-0 flex-1', NAME_WRAP_CLASS)}>{WEIGHTS_CHECK_COPY.confirm}</span>
    </label>
  );
}

/** What a screen calls the two answers, and says beside them. */
export type WeightsCheckWords = {
  tickFirst: string;
  tooMany: string;
  goBack: string;
  start: string;
  /** The start button's label while the send is on its way. */
  startPending: string;
  /** Accessible names, where the page has more than one such pair. Each starts with its label. */
  goBackName?: string;
  startName?: string;
};

/**
 * The check's footer: what to know before starting, then the way back and "Start with these weights",
 * stacked and both outline (a load that reaches a child is never the filled default). A tap on
 * either inside the grace is the double tap that opened the check, and a held Enter is held back.
 * Start does nothing until the list is ticked (`WeightsConfirm`); a tap on it then underlines the
 * line that says so and has it read out, and moves nothing.
 */
export function WeightsCheckFooter({
  weights,
  confirmed,
  message,
  messageId,
  pending,
  grace,
  onBack,
  onStart,
  words,
  id,
}: {
  weights: readonly CheckProgramWeight[];
  /** Whether this list is ticked (`WeightsConfirm`). */
  confirmed: boolean;
  /** A failed send, seen and heard here; or `messageId`, when the screen says it outside. */
  message?: string;
  messageId?: string;
  pending: boolean;
  grace: ReturnType<typeof useSureGrace>;
  onBack: () => void;
  onStart: () => void;
  words: WeightsCheckWords;
  id: string;
}) {
  const tooMany = tooManyToKeep(weights);
  // Taps on Start before the tick, for the list they were on: a new list starts from none.
  const [early, setEarly] = useState<{ weights: typeof weights; taps: number }>();
  const earlyTaps = !confirmed && early?.weights === weights ? early.taps : 0;
  const answer = (act: () => void, inactive: boolean) => (event: MouseEvent) => {
    if (inactive || grace.within(event.timeStamp)) return;
    act();
  };
  const startOrSay = () => {
    if (confirmed) onStart();
    else setEarly({ weights, taps: earlyTaps + 1 });
  };
  return (
    <div className="flex flex-col gap-2">
      <p id={`${id}-summary`} className={cn('text-sm font-medium', NAME_WRAP_CLASS)}>
        {tooMany ? words.tooMany : summaryOf(weights)}
      </p>
      {tooMany ? null : (
        <>
          <p
            id={`${id}-tick`}
            className={cn('text-sm', earlyTaps ? 'underline' : 'text-muted-foreground')}
          >
            {words.tickFirst}
          </p>
          {/* `sr-only` takes no space: the visible line above never changes size. */}
          <Announcer message={earlyTaps ? words.tickFirst : ''} messageKey={earlyTaps} />
        </>
      )}
      {message === undefined ? null : (
        <Announcer
          id={`${id}-message`}
          message={message}
          className={cn('text-sm font-medium', message ? 'min-h-5' : 'h-0')}
        />
      )}
      <Button
        type="button"
        variant="outline"
        size="lg"
        className={cn('w-full text-base', WRAP_BUTTON_CLASS, PENDING_CLASS)}
        aria-label={words.goBackName}
        aria-disabled={pending || undefined}
        onKeyDown={holdRepeat}
        onClick={answer(onBack, pending)}
      >
        {words.goBack}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className={cn('w-full text-base', WRAP_BUTTON_CLASS, PENDING_CLASS)}
        aria-label={words.startName}
        aria-disabled={!confirmed || pending || tooMany || undefined}
        aria-describedby={`${id}-summary ${tooMany ? '' : `${id}-tick `}${messageId ?? `${id}-message`}`}
        onKeyDown={holdRepeat}
        onClick={answer(startOrSay, pending || tooMany)}
      >
        {pending ? words.startPending : words.start}
      </Button>
    </div>
  );
}
