'use client';

import type { DayPlan } from '@mat-plan/shared';
import { useCallback, useMemo, useRef, useState } from 'react';

import { DayScreen, type DayScreenProps } from '@/components/day/day-screen';
import { useDayMove, type DayMove } from '@/components/day/use-move-toast';
import { useWorkoutOccurrence, type WorkoutOccurrence } from '@/components/day/workout-occurrence';
import { hasADayToMoveTo } from '@/components/program-builder/move-day/move-day-model';
import { MoveDaySheet } from '@/components/program-builder/move-day/move-day-sheet';
import { Button } from '@/components/ui/button';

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
 *   per workout, only when some day in reach does not have it (`hasADayToMoveTo`).
 */
export function DayWithMoves({
  athleteName,
  archived,
  ...screen
}: Omit<DayScreenProps, 'moveControl' | 'offersMove'> & {
  athleteName: string;
  archived: boolean;
}) {
  const { occurrences, profilePublicId, today }: DayPlan = screen.plan;
  const [moving, setMoving] = useState<{ card: WorkoutOccurrence; move: DayMove } | null>(null);
  const [open, setOpen] = useState(false);
  // Read by a move's answer, which can land after the sheet was cancelled.
  const isOpen = useRef(false);
  const tapped = useRef<HTMLElement | null>(null);

  const show = useCallback((next: boolean) => {
    isOpen.current = next;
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
  const offered = !archived && occurrences !== undefined;

  return (
    <>
      <DayScreen
        {...screen}
        moveControl={offered && screen.actions.moveWorkout ? control : undefined}
        offersMove={(id) => !!occurrences && hasADayToMoveTo(occurrences, id, today)}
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
            const result = await moving.move.moveWorkout(input);
            // Cancelled while it was on its way, and it was stored anyway: say so, with Move back.
            if (result.ok && !isOpen.current) moving.move.onDone({ line: '', stale: false });
            return result;
          }}
          onDone={moving.move.onDone}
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
