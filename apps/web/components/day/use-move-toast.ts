'use client';

import {
  newId,
  type DayActions,
  type DayPlan,
  type MoveWorkout,
  type MoveWorkoutRefusal,
  type MoveWorkoutResult,
} from '@mat-plan/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { moveBackOffer } from '@/components/program-builder/move-day/move-day-model';

import { DAY_COPY } from './day-copy';

/**
 * **What a card's Move day control hands back to the day** (Beta 1 crossing 1; chunk 3a L1-3b).
 * The integration's wrapper around lane P's Move day sheet passes `moveWorkout` and `onDone`
 * straight to the sheet, so the day sees each move's request and receipt and says the line after
 * it, with Move back. `null` when the route has not wired `actions.moveWorkout`.
 */
export type DayMove = {
  /** The day's own write (pinned like the others), which also remembers the move. */
  moveWorkout(input: MoveWorkout): Promise<MoveWorkoutResult>;
  /** The sheet's `onDone`: called once focus is back, after a success or a stale answer. */
  onDone(done: { line: string; stale: boolean }): void;
};

export const DayMoveContext = createContext<DayMove | null>(null);

/** The day's move hand-back, for the Move day control; `null` outside the day or when not wired. */
export function useDayMove(): DayMove | null {
  return useContext(DayMoveContext);
}

type Moved = { input: MoveWorkout; fromDay: string; toDay: string; workout: string };

/** The line's state: one move, or a fixed sentence (a stale answer, or Move back's answer). */
type Line = {
  /** Bumped each time the line should take focus. */
  focus: number;
  moved: Moved | null;
  /** Replaces the move's sentence once set; Move back is then gone. */
  said: string | null;
  /** Move back's one attempt: a retry resends it. */
  clientId: string;
  pending: boolean;
  /** A dropped Move back: its sentence, with the button kept. */
  failed: boolean;
};

export type MoveLineView = {
  text: string;
  focus: number;
  /** The day Move back goes to, said in a sentence; `null`: no Move back. */
  backTo: string | null;
  pending: boolean;
  moveBack(): void;
};

/** The workout's name as the day shows it, else as the move list does. */
function workoutName(plan: DayPlan, input: MoveWorkout): string {
  const card = plan.workouts.find(
    (w) =>
      w.workoutPublicId === input.workoutPublicId &&
      (w.moved?.firstDueDay ?? plan.day) === input.firstDueDay,
  );
  const listed = plan.occurrences?.find(
    (o) => o.workoutPublicId === input.workoutPublicId && o.firstDueDay === input.firstDueDay,
  );
  return card?.name ?? listed?.name ?? '';
}

/**
 * Move back's answer to each refusal word (a new word is a compile break here, on purpose). The
 * line then has no Move back, and the page re-reads. `retry` keeps the button and is handled first.
 */
const REFUSED: Record<MoveWorkoutRefusal, (m: Moved, home: string, on: string) => string> = {
  retry: () => DAY_COPY.moveLine.failed,
  started: (m, _home, on) => DAY_COPY.moveLine.started(m.workout, on),
  not_scheduled: (m, home, on) =>
    m.fromDay === m.input.firstDueDay
      ? DAY_COPY.moveLine.notDue(m.workout, home, on)
      : DAY_COPY.moveLine.changed,
  not_found: () => DAY_COPY.moveLine.changed,
  invalid: () => DAY_COPY.moveLine.changed,
  out_of_window: () => DAY_COPY.moveLine.changed,
  past_day: () => DAY_COPY.moveLine.changed,
  already_on_day: () => DAY_COPY.moveLine.changed,
  limit_reached: () => DAY_COPY.moveLine.changed,
  moved_home: () => DAY_COPY.moveLine.changed,
};

/**
 * **The line after a move, and its Move back** (P2; the prototype's change line). The state lives
 * in the day section, which is keyed by athlete and day, so leaving the day clears it; it stays
 * until the next move otherwise (no timer, as the shared Undo line). Whether Move back is offered
 * is the program page's own rule, `moveBackOffer` (one function for both pages, spec § Delta 6,
 * decision 10), read against the latest plan's `occurrences` each render, so a move home's button arrives with
 * the re-read. `announce` says only a dropped Move back's sentence, which keeps focus on the button;
 * every other answer moves focus to the line, which reads it.
 */
export function useMoveToast({
  plan,
  actions,
  readOnly,
  announce,
  reload,
}: {
  plan: DayPlan;
  actions: DayActions;
  readOnly: boolean;
  announce(text: string): void;
  reload(): void;
}): { context: DayMove | null; line: MoveLineView | null } {
  const [line, setLine] = useState<Line | null>(null);
  // The plan as of the last commit, for the name of a workout the sheet moves (an event, not a render).
  const planRef = useRef(plan);
  useEffect(() => {
    planRef.current = plan;
  }, [plan]);
  // The latest call only: a move cancelled in flight and then another must not show the first.
  const lastCall = useRef(0);
  const lastMoved = useRef<Moved | null>(null);
  // The move the line shows now, so a late Move back answer for a replaced line says nothing.
  const shownMoved = useRef<Moved | null>(null);
  const write = actions.moveWorkout;

  const context = useMemo<DayMove | null>(() => {
    if (!write) return null;
    return {
      moveWorkout: async (input) => {
        const call = ++lastCall.current;
        lastMoved.current = null;
        // Named from the plan the move was made on: the re-read may no longer list the workout here.
        const workout = workoutName(planRef.current, input);
        const result = await write(input);
        if (call === lastCall.current && result.ok) {
          lastMoved.current = { input, fromDay: result.fromDay, toDay: result.toDay, workout };
        }
        return result;
      },
      onDone: ({ line: sheetLine, stale }) => {
        const moved = stale ? null : lastMoved.current;
        if (!stale && !moved) return;
        shownMoved.current = moved;
        setLine((was) => ({
          focus: (was?.focus ?? 0) + 1,
          moved,
          said: stale ? sheetLine : null,
          clientId: newId(),
          pending: false,
          failed: false,
        }));
      },
    };
  }, [write]);

  const moveBack = useCallback(async () => {
    const now = line;
    const moved = now?.moved;
    if (!now || !moved || now.pending || now.said || !write) return;
    const today = plan.today;
    const offered = moveBackOffer(moved.input, moved, plan.occurrences, today);
    const backDay = offered.kind === 'yes' ? offered.toDay : null;
    if (!backDay) return;
    setLine({ ...now, pending: true });
    let result: MoveWorkoutResult;
    try {
      result = await write({
        clientId: now.clientId,
        profilePublicId: moved.input.profilePublicId,
        workoutPublicId: moved.input.workoutPublicId,
        firstDueDay: moved.input.firstDueDay,
        toDay: backDay,
      });
    } catch {
      result = { ok: false, reason: 'retry' };
    }
    const day = (d: string) => DAY_COPY.daySaid(d, today);
    if (!result.ok && result.reason === 'retry') {
      // Focus stays on the button, so the sentence is said: a described-by text is not re-read.
      setLine((was) =>
        was && was.moved === moved ? { ...was, pending: false, failed: true } : was,
      );
      if (shownMoved.current === moved) announce(DAY_COPY.moveLine.failed);
      return;
    }
    const said = result.ok
      ? DAY_COPY.moveLine.back(moved.workout, day(result.toDay))
      : REFUSED[result.reason](moved, day(moved.input.firstDueDay), day(moved.toDay));
    setLine((was) =>
      was && was.moved === moved
        ? { ...was, focus: was.focus + 1, said, pending: false, failed: false }
        : was,
    );
    reload();
  }, [line, plan, write, announce, reload]);

  if (!line) return { context, line: null };
  const { moved } = line;
  const today = plan.today;
  const day = (d: string) => DAY_COPY.daySaid(d, today);
  // `wait` (no matching entry re-read yet) and `no` both show no button.
  const offered =
    moved && line.said === null ? moveBackOffer(moved.input, moved, plan.occurrences, today) : null;
  const offer = offered?.kind === 'yes' ? offered.toDay : null;
  const backDay = readOnly ? null : offer;
  let text: string;
  if (line.said !== null) text = line.said;
  else if (!moved) text = '';
  // A dropped Move back whose offer a later re-read withdrew (it may have landed): no "try again".
  else if (line.failed) text = offer ? DAY_COPY.moveLine.failed : DAY_COPY.moveLine.unconfirmed;
  else if (moved.fromDay === moved.toDay)
    text = [DAY_COPY.moveLine.already(moved.workout, day(moved.toDay))]
      .concat(moved.input.reason ? [DAY_COPY.moveLine.reasonNotSaved] : [])
      .join(' ');
  else if (moved.toDay === moved.input.firstDueDay)
    text = DAY_COPY.moveLine.back(moved.workout, day(moved.toDay));
  else text = DAY_COPY.moveLine.moved(moved.workout, day(moved.fromDay), day(moved.toDay));
  return {
    context,
    line: {
      text,
      focus: line.focus,
      backTo: backDay && day(backDay),
      pending: line.pending,
      moveBack: () => void moveBack(),
    },
  };
}
