'use client';

import type { DayPlan } from '@mat-plan/shared';
import { useCallback, useMemo, useRef, useState } from 'react';

import { useDayMove, type DayMove } from '@/components/day/use-move-toast';
import { useWorkoutOccurrence, type WorkoutOccurrence } from '@/components/day/workout-occurrence';
import { hasADayToMoveTo } from '@/components/program-builder/move-day/move-day-model';
import { MoveDaySheet } from '@/components/program-builder/move-day/move-day-sheet';
import { Button } from '@/components/ui/button';

import { LiveDayScreen, type LiveDayScreenProps } from './live-day-screen';

/**
 * **Move day on the day page** (Beta 1 crossing 1; chunk 2w 2w6): the one place that knows both the
 * day screen and the program builder's Move day sheet, so neither imports the other. The page keys
 * `DayWithMoves` by athlete and day, as `DayScreen` keys itself.
 *
 * - **One sheet for the day**, mounted once a card is tapped, above the cards: a card that leaves with
 *   the re-read does not take the sheet, or the focus it hands back, with it.
 * - **`DayMove` is provided inside `DayScreen`**, below this component, so the tapped control hands it
 *   up with the occurrence.
 * - **Offered only where the page has the list** (`plan.occurrences`) and the athlete is not archived;
 *   per workout, only when some day in reach does not have it (`hasADayToMoveTo`) and its program
 *   does not end today.
 */
export function DayWithMoves({
  athleteName,
  archived,
  ...screen
}: Omit<LiveDayScreenProps, 'moveControl' | 'offersMove'> & {
  athleteName: string;
  archived: boolean;
}) {
  const { occurrences, profilePublicId, today, currentPrograms }: DayPlan = screen.plan;
  const [moving, setMoving] = useState<{ card: WorkoutOccurrence; move: DayMove } | null>(null);
  const [open, setOpen] = useState(false);
  // Read by a move's answer, which can land after the sheet was cancelled.
  const isOpen = useRef(false);
  const opening = useRef(0);
  const lastCall = useRef(0);
  // A cancelled move that was stored while another card's sheet was open: said once that one closes.
  const late = useRef<(() => void) | null>(null);
  const tapped = useRef<HTMLElement | null>(null);

  const show = useCallback((next: boolean) => {
    isOpen.current = next;
    if (next) opening.current += 1;
    setOpen(next);
  }, []);
  // One element for the life of the day: the cards are memoised.
  const control = useMemo(
    () => (
      <MoveDayControl
        onTap={(button, card, move) => {
          tapped.current = button;
          setMoving({ card, move });
          show(true);
        }}
      />
    ),
    [show],
  );
  // A program ending today: the write refuses every day after it, so nothing on it is offered.
  const ending = new Set(currentPrograms.filter((p) => p.endsToday).map((p) => p.programPublicId));
  const offered = !archived && occurrences !== undefined;

  return (
    <>
      <LiveDayScreen
        {...screen}
        moveControl={offered && screen.actions.moveWorkout ? control : undefined}
        offersMove={(id) =>
          !!occurrences &&
          !occurrences.some((o) => o.workoutPublicId === id && ending.has(o.programPublicId)) &&
          hasADayToMoveTo(occurrences, id, today)
        }
      />
      {moving ? (
        <MoveDaySheet
          open={open}
          onOpenChange={show}
          returnFocusTo={tapped}
          // The day's own line takes focus right after (`onDone`), a stale answer's included.
          staleFocusTo={tapped}
          athlete={{ profilePublicId, name: athleteName }}
          today={today}
          occurrences={occurrences}
          from={moving.card}
          moveWorkout={async (input) => {
            const call = ++lastCall.current;
            const from = opening.current;
            late.current = null;
            const result = await moving.move.moveWorkout(input);
            if (result.ok && call === lastCall.current) {
              // Cancelled while it was on its way, and it was stored anyway: say so, with Move back.
              const say = () => moving.move.onDone({ line: '', stale: false });
              if (!isOpen.current) say();
              else if (opening.current !== from) late.current = say;
            }
            return result;
          }}
          onDone={moving.move.onDone}
          onCancelled={() => {
            // The first sheet's close can finish after the next one opened: wait for that one.
            if (isOpen.current) return;
            late.current?.();
            late.current = null;
          }}
        />
      ) : null}
    </>
  );
}

/** The card's own line: a quiet button named with its workout, since a day can hold several. */
function MoveDayControl({
  onTap,
}: {
  onTap(button: HTMLElement, card: WorkoutOccurrence, move: DayMove): void;
}) {
  const card = useWorkoutOccurrence();
  const move = useDayMove();
  if (!card || !move) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      // Its words line up with the card's, whose edge the button's own padding would push them off.
      className="-ml-2.5 min-h-11"
      aria-label={`Move day: ${card.name}`}
      onClick={(event) => onTap(event.currentTarget, card, move)}
    >
      Move day
    </Button>
  );
}
