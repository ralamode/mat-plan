'use client';

import type { DayPlan } from '@mat-plan/shared';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { DAY_COPY } from '@/components/day/day-copy';
import { useDay } from '@/components/day/day-context';
import {
  loadOnce,
  SHEET_WAIT_MS,
  watchForMoveOn,
  whenIdle,
  within,
} from '@/components/day/load-on-demand';
import { ON_BAND_SURFACE_CLASS } from '@/components/day/row-parts';
import { useDayMove, type DayMove } from '@/components/day/use-move-toast';
import { useWorkoutOccurrence, type WorkoutOccurrence } from '@/components/day/workout-occurrence';
import {
  hasADayToMoveTo,
  missedOccurrences,
} from '@/components/program-builder/move-day/move-day-model';
import { Announcer } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { PENDING_CLASS } from '@/components/ui/pending-class';
import { useAttempt } from '@/components/ui/use-attempt';
import { cn } from '@/lib/utils';

import { LiveDayScreen, type LiveDayScreenProps } from './live-day-screen';

type Sheet =
  (typeof import('@/components/program-builder/move-day/move-day-sheet'))['MoveDaySheet'];

/**
 * The sheet's code, fetched apart from the day page's own (PERF-1's per-route budget). Exported for
 * the tests, which load it up front so a tap opens at once, as it does after the idle prefetch.
 */
export const moveDaySheet = loadOnce<Sheet>(() =>
  import('@/components/program-builder/move-day/move-day-sheet').then((m) => m.MoveDaySheet),
);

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
 * - **The sheet's code loads once a card offers it** (`moveDaySheet`), never with the page.
 * - **Today's page also offers what was missed** (P3): one button over the same sheet, only while
 *   `missedOccurrences` lists something. It opens the sheet as a card's Move day does
 *   (`useOpenOnDemand`), and shares their tap count.
 */
export function DayWithMoves({
  athleteName,
  archived,
  ...screen
}: Omit<LiveDayScreenProps, 'moveControl' | 'missedControl' | 'headingRef' | 'offersMove'> & {
  athleteName: string;
  archived: boolean;
}) {
  const { occurrences, profilePublicId, today, day, programs, currentPrograms }: DayPlan =
    screen.plan;
  // `card: null` is the missed list, whose programs are read from the plan at each render.
  const [moving, setMoving] = useState<{
    card: WorkoutOccurrence | null;
    move: DayMove;
    Sheet: Sheet;
  } | null>(null);
  const [open, setOpen] = useState(false);
  // Read by a move's answer, which can land after the sheet was cancelled.
  const isOpen = useRef(false);
  const opening = useRef(0);
  const lastCall = useRef(0);
  // A cancelled move that was stored while another card's sheet was open: said once that one closes.
  const late = useRef<(() => void) | null>(null);
  const tapped = useRef<HTMLElement | null>(null);
  const latestTap = useRef(0);
  const countTap = useCallback(() => ++latestTap.current, []);
  const isLatestTap = useCallback((tap: number) => tap === latestTap.current, []);
  const heading = useRef<HTMLHeadingElement>(null);

  const show = useCallback((next: boolean) => {
    isOpen.current = next;
    if (next) opening.current += 1;
    setOpen(next);
  }, []);
  // One element for the life of the day: the cards are memoised.
  const control = useMemo(
    () => (
      <MoveDayControl
        countTap={countTap}
        isLatestTap={isLatestTap}
        onOpen={(button, card, move, Sheet) => {
          tapped.current = button;
          setMoving({ card, move, Sheet });
          show(true);
        }}
      />
    ),
    [show, countTap, isLatestTap],
  );
  // One element, as `control` is: a re-read does not re-render it; its fixed slot keeps it mounted.
  const missedControl = useMemo(
    () => (
      <MissedControl
        countTap={countTap}
        isLatestTap={isLatestTap}
        onOpen={(button, move, Sheet) => {
          tapped.current = button;
          setMoving({ card: null, move, Sheet });
          show(true);
        }}
      />
    ),
    [show, countTap, isLatestTap],
  );
  // A program ending today: the write refuses every day after it, so nothing on it is offered.
  const ending = new Set(currentPrograms.filter((p) => p.endsToday).map((p) => p.programPublicId));
  const offered = !archived && occurrences !== undefined && !!screen.actions.moveWorkout;
  const missedOnPrograms = programs.map((p) => p.programPublicId).filter((id) => !ending.has(id));
  const anyMissed =
    offered && day === today && missedOccurrences(occurrences, missedOnPrograms, today).length > 0;

  return (
    <>
      <LiveDayScreen
        {...screen}
        moveControl={offered ? control : undefined}
        missedControl={anyMissed ? missedControl : undefined}
        headingRef={heading}
        offersMove={(id) =>
          !!occurrences &&
          !occurrences.some((o) => o.workoutPublicId === id && ending.has(o.programPublicId)) &&
          hasADayToMoveTo(occurrences, id, today)
        }
      />
      {moving ? (
        <moving.Sheet
          open={open}
          onOpenChange={show}
          returnFocusTo={tapped}
          // The day's own line takes focus right after (`onDone`), a stale answer's included.
          staleFocusTo={tapped}
          athlete={{ profilePublicId, name: athleteName }}
          today={today}
          occurrences={occurrences}
          from={moving.card ?? { missedOnPrograms }}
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
            // The control left with a re-read (its last workout was logged elsewhere): the section.
            if (moving.card === null && !tapped.current?.isConnected) heading.current?.focus();
            late.current?.();
            late.current = null;
          }}
        />
      ) : null}
    </>
  );
}

/** What a button that opens the sheet says while it waits, and once a person has moved on. */
type OpenCopy = { opening: string; ready: string; failedAway: string };

/**
 * **Opening the sheet from a button**, the card's Move day and today's missed button alike, so the
 * two cannot drift:
 *
 * - **The sheet's code is prefetched on idle**, and on the button's pointerdown or focus. Once it
 *   has landed, a tap opens in the same frame.
 * - **A tap before that** makes the button say "Opening…" and keep focus. The sheet opens when the
 *   code lands, unless the person has moved on (a tap or focus elsewhere; a scroll is not one): the
 *   button is itself again at once, and they are told when it is ready or has failed. Only the latest
 *   tap on any of the day's move buttons opens or speaks (`isLatestTap`).
 * - **A load that fails or takes `SHEET_WAIT_MS`** is a line beside the button, never the page's
 *   error screen. The next tap clears it. It loads again after a failure; a load that only stalled is
 *   waited on again, because the browser shares one request per file.
 * - **Leaving the page, or the button leaving it** (its card started, the last missed workout gone),
 *   ends the wait: a late sheet opens nothing.
 */
function useOpenOnDemand({
  countTap,
  isLatestTap,
  copy,
}: {
  countTap(): number;
  isLatestTap(tap: number): boolean;
  copy: OpenCopy;
}) {
  const { announce } = useDay();
  const [waiting, setWaiting] = useState(false);
  // Numbered, so the same line a second time is read again.
  const [failure, setFailure] = useState({ seq: 0, shown: false });
  const failedId = useId();
  const { begin, isCurrent } = useAttempt();
  useEffect(() => whenIdle(moveDaySheet.prefetch), []);

  async function open(button: HTMLElement, onSheet: (Sheet: Sheet) => void) {
    if (waiting) return;
    const tap = countTap();
    setFailure((was) => ({ ...was, shown: false }));
    const now = moveDaySheet.now();
    if (now) return onSheet(now);
    const n = begin();
    setWaiting(true);
    announce(copy.opening);
    const stopWatching = watchForMoveOn(button, {
      tap: 'click',
      onMoveOn: () => {
        if (isCurrent(n)) setWaiting(false);
      },
    });
    // Offline, too slow or a stale build: one line for all three.
    const Sheet = await within(moveDaySheet.get(), SHEET_WAIT_MS).catch(() => null);
    const movedOn = stopWatching();
    if (!isCurrent(n)) return;
    if (movedOn) {
      if (isLatestTap(tap)) announce(Sheet ? copy.ready : copy.failedAway);
      return;
    }
    setWaiting(false);
    if (Sheet) return onSheet(Sheet);
    setFailure((was) => ({ seq: was.seq + 1, shown: true }));
  }

  return {
    waiting,
    open,
    /** The button's own props: what it says to a screen reader while it waits, and the prefetch. */
    buttonProps: {
      'aria-describedby': failure.shown ? failedId : undefined,
      // `aria-disabled`, never `disabled`: focus stays on it while it waits.
      'aria-disabled': waiting || undefined,
      onPointerDown: moveDaySheet.prefetch,
      onFocus: moveDaySheet.prefetch,
    },
    /* On a band (a card's line) the chip lifts `destructive` to AA (4.31:1 on the band alone);
       above the cards it is the page's own surface. */
    failureLine: (
      <Announcer
        id={failedId}
        message={failure.shown ? DAY_COPY.openFailed : ''}
        messageKey={failure.shown ? failure.seq : undefined}
        className={cn(
          ON_BAND_SURFACE_CLASS,
          'text-destructive min-w-0 rounded text-sm not-empty:px-1',
        )}
      />
    ),
  };
}

type TapCount = {
  /** Numbers a tap on any of the day's move buttons. */
  countTap(): number;
  isLatestTap(tap: number): boolean;
};

/**
 * The card's own line: a quiet button named with its workout, since a day can hold several. Its
 * failure line sits in the card's 44px line, which grows only at about 200% text on a narrow phone.
 */
function MoveDayControl({
  onOpen,
  ...taps
}: TapCount & {
  onOpen(button: HTMLElement, card: WorkoutOccurrence, move: DayMove, Sheet: Sheet): void;
}) {
  const card = useWorkoutOccurrence();
  const move = useDayMove();
  const { waiting, open, buttonProps, failureLine } = useOpenOnDemand({
    ...taps,
    copy: DAY_COPY.moveDay,
  });
  if (!card || !move) return null;

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        // Its words line up with the card's, whose edge the button's own padding would push them off.
        className={cn('-ml-2.5 min-h-11', PENDING_CLASS)}
        aria-label={
          waiting ? DAY_COPY.moveDay.openingLabel(card.name) : DAY_COPY.moveDay.openLabel(card.name)
        }
        {...buttonProps}
        onClick={(event) => {
          // Read now: React clears `currentTarget` once the handler returns.
          const button = event.currentTarget;
          void open(button, (Sheet) => onOpen(button, card, move, Sheet));
        }}
      >
        {waiting ? DAY_COPY.moveDay.opening : DAY_COPY.moveDay.open}
      </Button>
      {failureLine}
    </div>
  );
}

/**
 * Today's way to a workout missed on an earlier day. No count: the page does not nag. The label
 * wraps, so 200% text on a phone does not widen the page; on a phone the failure line wraps under
 * it. Its words are its name, waiting too ("Opening missed workouts…"), since no heading says what
 * opens.
 */
function MissedControl({
  onOpen,
  ...taps
}: TapCount & { onOpen(button: HTMLElement, move: DayMove, Sheet: Sheet): void }) {
  const move = useDayMove();
  const copy = DAY_COPY.missedMove;
  const { waiting, open, buttonProps, failureLine } = useOpenOnDemand({ ...taps, copy });
  if (!move) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      <Button
        type="button"
        variant="ghost"
        className={cn(
          '-ml-2.5 h-auto min-h-11 max-w-full text-left whitespace-normal',
          PENDING_CLASS,
        )}
        {...buttonProps}
        onClick={(event) => {
          const button = event.currentTarget;
          void open(button, (Sheet) => onOpen(button, move, Sheet));
        }}
      >
        {waiting ? copy.opening : copy.open}
      </Button>
      {failureLine}
    </div>
  );
}
