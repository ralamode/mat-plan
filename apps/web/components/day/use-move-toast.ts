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

import { DAY_COPY } from './day-copy';
import { moveBackDay, reReadMoves } from './move-back';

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
  /**
   * Replaces the move's sentence once set; Move back is then gone. Move back's answers are said
   * again each render, so one left open past midnight never calls yesterday "today"; a stale sheet's
   * line comes finished, so it keeps its words.
   */
  said: ((today: string) => string) | null;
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
const REFUSED: Record<MoveWorkoutRefusal, (m: Moved, today: string) => string> = {
  retry: () => DAY_COPY.moveLine.failed,
  started: (m, today) => DAY_COPY.moveLine.started(m.workout, m.toDay, today),
  not_scheduled: (m, today) =>
    m.fromDay === m.input.firstDueDay
      ? DAY_COPY.moveLine.notDue(m.workout, m.input.firstDueDay, m.toDay, today)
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
 * is `moveBackDay`, read against the latest plan each render, so a move home's button arrives with
 * the re-read. `announce` says only a dropped Move back's sentence, which keeps focus on the button;
 * every other answer moves focus to the line, which reads it.
 */
export function useMoveToast({
  plan,
  actions,
  announce,
  reload,
}: {
  plan: DayPlan;
  actions: DayActions;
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
          said: stale ? () => sheetLine : null,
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
    const backDay = moveBackDay(moved.input, moved, today, reReadMoves(plan));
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
    if (!result.ok && result.reason === 'retry') {
      // Focus stays on the button, so the sentence is said: a described-by text is not re-read.
      setLine((was) =>
        was && was.moved === moved ? { ...was, pending: false, failed: true } : was,
      );
      if (shownMoved.current === moved) announce(DAY_COPY.moveLine.failed);
      return;
    }
    const answer = result;
    const said = (now: string) => {
      if (!answer.ok) return REFUSED[answer.reason](moved, now);
      // Nothing to do: it was already there (another device, or this phone's own move that
      // landed after Cancel).
      const back = answer.fromDay === answer.toDay ? 'backElsewhere' : 'back';
      return DAY_COPY.moveLine[back](moved.workout, answer.toDay, now);
    };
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
  // Not gated on a day that cannot be logged: every day ahead is one, and a move onto it can still
  // go back. `moveBackDay` holds the rule, and the write decides.
  const offer =
    moved && line.said === null ? moveBackDay(moved.input, moved, today, reReadMoves(plan)) : null;
  let text: string;
  if (line.said !== null) text = line.said(today);
  else if (!moved) text = '';
  // A dropped Move back whose offer a later re-read withdrew (it may have landed): no "try again".
  else if (line.failed) text = offer ? DAY_COPY.moveLine.failed : DAY_COPY.moveLine.unconfirmed;
  else if (moved.fromDay === moved.toDay)
    text = [DAY_COPY.moveLine.already(moved.workout, moved.toDay, today)]
      .concat(moved.input.reason ? [DAY_COPY.moveLine.reasonNotSaved] : [])
      .join(' ');
  else if (moved.toDay === moved.input.firstDueDay)
    text = DAY_COPY.moveLine.back(moved.workout, moved.toDay, today);
  else text = DAY_COPY.moveLine.moved(moved.workout, moved.fromDay, moved.toDay, today);
  return {
    context,
    line: {
      text,
      focus: line.focus,
      backTo: offer && day(offer),
      pending: line.pending,
      moveBack: () => void moveBack(),
    },
  };
}
