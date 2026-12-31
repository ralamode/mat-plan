'use client';

import {
  newId,
  PROGRAM_REFUSAL,
  type MoveWorkoutResult,
  type ProgramActions,
  type ProgramView,
} from '@mat-plan/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import {
  backOnText,
  MOVE_BACK_COPY,
  MOVE_BACK_REFUSAL_COPY,
  MOVE_COPY,
  MOVE_REFUSAL_COPY,
  MOVE_SHEET_COPY,
  atTheBottomText,
  backElsewhereText,
  keptDaySaid,
  moveADayLabel,
  moveBackFailedText,
  moveBackName,
  moveDaySaid,
  movedLineText,
  movedNoBackText,
  movedRowParts,
  movingBackName,
  movingToName,
  moveToLabel,
  moveToName,
} from './move-copy';
import {
  moveBackOffer,
  movedOn,
  occurrenceKey,
  type MoveBackOffer,
} from './move-day/move-day-model';
import { MoveDaySheet, type SheetDone, type SheetMoved } from './move-day/move-day-sheet';
import { afterDialogs, pageHeld } from './after-dialogs';
import { PutOn } from './put-on-dialog';
import { BuilderLink } from './route-link';
import type { Report, StatusAction } from './status-line';

import { Button } from '@/components/ui/button';
import {
  athletePath,
  FOCUS_TARGET_CLASS,
  INLINE_LINK_CLASS,
  NAME_WRAP_CLASS,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

import {
  athleteHint,
  BUILDER_COPY,
  PENDING_CLASS,
  takenOffText,
  takeOffFailedText,
  takeOffLabel,
  takingOffLabel,
} from './builder-text';

const HEADING_ID = 'program-whos-on-it';

/**
 * How long a first move's line waits for the re-read's `canMoveBack` before it is said without
 * Move back (P2b; a guess at a slow gym connection's refresh, a Tech-Debt row to measure).
 */
export const MOVE_BACK_WAIT_MS = 4000;

/**
 * The page's last move (P2b), the one Move back is offered for. `clientId` is Move back's, minted
 * once per move; `phase` is `waiting` while a first move's line waits for the re-read.
 */
type LastMove = {
  athlete: { profilePublicId: string; name: string };
  moved: SheetMoved;
  clientId: string;
  phase: 'waiting' | 'said';
  /** `seq()` once the move was made: anything said after it drops a waiting line. */
  seq: number;
};

/**
 * Focus is still where the tap left it: on the button, or lost because the button unmounted. An
 * answer that lands after the person has moved on (into Rename, say) must not pull focus away; on
 * a phone that would close the keyboard mid-word.
 */
const focusStayed = (tapped: HTMLElement | undefined) => {
  const at = document.activeElement;
  return !at || at === document.body || at === tapped;
};

/**
 * "Who's on it", with Take off (FAM-1 step 8a; the prototype's `takeoff`), wired at step 15.
 *
 * - **Each name is a link to the athlete's day page** (step 15, UX1-S4): after a Put on, the way to
 *   see what they now have. The row around it stays the focus target after a Take off.
 * - Take off shows only when the route supplies `takeOff` and the athlete has no last day yet. No
 *   confirm, as the prototype: it ends the program after today, and its message says how to undo it.
 * - **Focus has somewhere to go.** The button unmounts on success: someone who had started stays
 *   listed with a last day, so focus moves to their row; someone who had not started leaves the
 *   list, so focus moves to the section's heading. The message is reported after the move, so the
 *   polite announcement is not cut off by it. Only if focus is still where the tap left it: an
 *   answer that lands after the person moved on leaves their focus alone.
 * - A refusal keeps the button, refocuses it and says so as an alert, and so does a Take off that
 *   throws (a dropped connection), so no button is left pending. `not_found` is a stale page
 *   instead: it refreshes and says nothing was done, since "Try again" would refuse again. While one Take off is pending,
 *   every Take off button is `aria-disabled`.
 * - **"Move a day"** (BETA1-G1 P2a) shows only when the route supplies `moveWorkout`, on each
 *   athlete who has started and has no last day. Nothing outside the sheet's content renders from
 *   `occurrences` (that content is unmounted while closed), so the page's HTML is the same with
 *   the list or without it. When it shows, the row's controls take their own line under the name, Move a
 *   day at its start and Take off (which has no confirm) at its end.
 * - **Move back** (P2b; spec P2's toast rule): after a move, the bar says whose workout moved, from
 *   which day to which, and offers Move back when `moveBackOffer` says so. A first move (its
 *   `fromDay` is the first due day) is decided by the re-read's `canMoveBack`: the bar is cleared at
 *   once, and the line waits for the re-read (or `MOVE_BACK_WAIT_MS`), said at most once, and never
 *   over anything said since or while Move a day is open. The button acts on the move it was made
 *   for; a retry keeps it, and its focus; any other answer drops it. No Move back after a Move back.
 * - **Never behind a dialog** (`afterDialogs`): while Put on, Copy or Move a day is open the page is
 *   `aria-hidden` under it, so a first move's line or a Move back answer that lands then is held
 *   until the dialog has closed and focus is back on its trigger. A held first move's line, or a
 *   held success, is dropped if the dialog said something; a held refusal or retry is still said
 *   (it answers the parent's own tap), the retry naming where its button is.
 * - **"Moved" lines** under each athlete: this program's moved entries from today on (`movedOn`),
 *   the workout's own day → where it is now. Only the sheet and these lines read `occurrences`, and
 *   these only moved entries: the trigger never reads the list.
 */
export function WhosOnIt({
  program,
  takeOff,
  putOn,
  chooseDays,
  moveWorkout,
  startedFrom = null,
  onStatus,
  statusSeq,
}: {
  program: ProgramView;
  takeOff: ProgramActions['takeOff'];
  /** "Put someone on this program…": shown only when the route supplies it (since step 15). */
  putOn: ProgramActions['putOn'];
  /** Put on asks for days (spec P1) once Change days is wired: `PutOn`'s docblock says why. */
  chooseDays: boolean;
  /** "Move a day": shown only when the route supplies it (chunk 2w wires it live). */
  moveWorkout: ProgramActions['moveWorkout'];
  /** The athlete whose day opened the page (the starter's copy): `PutOn` matches it, untrusted. */
  startedFrom?: string | null;
  /** Reports to the page's status line; `alert` for a refusal the person must act on. */
  onStatus: Report;
  /** The status line's report count (`useStatusLine`'s `seq`). */
  statusSeq: () => number;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const rows = useRef(new Map<string, HTMLElement>());
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The athlete Move day was last opened for, kept by name: the sheet stays mounted for them while
  // it closes, even when a stale answer's refresh drops their row.
  const [moveFor, setMoveFor] = useState<{ profilePublicId: string; name: string } | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const moveTrigger = useRef<HTMLElement | null>(null);
  const moving = moveFor
    ? program.athletes.find((a) => a.profilePublicId === moveFor.profilePublicId)
    : undefined;
  // Each athlete's "Move a day", where focus goes after Move back answers.
  const moveButtons = useRef(new Map<string, HTMLButtonElement>());
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  // The same, for an answer that lands later: has another move been made since the tap?
  const lastMoveRef = useRef<LastMove | null>(null);
  const keepLastMove = (next: (was: LastMove | null) => LastMove | null) => {
    const value = next(lastMoveRef.current);
    lastMoveRef.current = value;
    setLastMove(value);
  };
  const [timedOut, setTimedOut] = useState<string | null>(null);
  // The one line held while a dialog is open (`afterDialogs`): a newer one replaces it.
  const held = useRef<() => void>(() => {});
  useEffect(() => () => held.current(), []);
  const whenNoDialog = (say: () => void) => {
    held.current();
    held.current = afterDialogs(say);
  };
  const { today, programPublicId } = program;

  const offerFor = (move: LastMove): MoveBackOffer =>
    moveBackOffer(
      move.moved,
      move.moved,
      program.athletes.find((a) => a.profilePublicId === move.athlete.profilePublicId)?.occurrences,
      today,
    );
  const waiting = lastMove?.phase === 'waiting' ? lastMove : null;
  const waitingOffer = waiting
    ? timedOut === waiting.clientId && offerFor(waiting).kind === 'wait'
      ? 'no'
      : offerFor(waiting).kind
    : null;

  /** The move's line, with Move back when it is offered. */
  function sayMove(move: LastMove, offer: MoveBackOffer) {
    const { moved } = move;
    const context = {
      name: move.athlete.name,
      workout: moved.workout,
      from: moveDaySaid(moved.fromDay, today),
      to: moveDaySaid(moved.toDay, today),
      past: moved.toDay < today,
    };
    const home = moved.toDay === moved.firstDueDay;
    if (offer.kind !== 'yes') {
      onStatus(home ? backOnText(context) : movedNoBackText(context));
      return;
    }
    const names = { name: move.athlete.name, workout: moved.workout };
    const action: StatusAction = home
      ? {
          key: move.clientId,
          label: moveToLabel(offer.toDay, today),
          name: moveToName(context.from, names),
          pendingLabel: MOVE_SHEET_COPY.moving,
          pendingName: movingToName(context.from, names),
          run: () => moveBack(move, offer.toDay, action),
        }
      : {
          key: move.clientId,
          label: MOVE_BACK_COPY.moveBack,
          name: moveBackName(context.from, names),
          pendingLabel: MOVE_BACK_COPY.movingBack,
          pendingName: movingBackName(context.from, names),
          run: () => moveBack(move, offer.toDay, action),
        };
    onStatus(
      home ? backOnText(context) : movedLineText(context),
      'status',
      action,
      atTheBottomText(action.label),
    );
  }

  /** The sheet moved a workout, or answered without moving one. */
  function moveDone(done: SheetDone, athlete: { profilePublicId: string; name: string }) {
    if (!done.moved) {
      onStatus(done.line);
      return;
    }
    const move: LastMove = {
      athlete,
      moved: done.moved,
      clientId: newId(),
      phase: 'said',
      seq: 0,
    };
    const offer = offerFor(move);
    if (offer.kind !== 'wait') {
      keepLastMove(() => move);
      sayMove(move, offer);
      return;
    }
    // A first move before the re-read: clear any earlier move's button at once, then wait.
    onStatus('');
    keepLastMove(() => ({ ...move, phase: 'waiting', seq: statusSeq() }));
  }

  /** Move back: one `moveWorkout` to the day it left, under the move's own `clientId`. */
  async function moveBack(move: LastMove, toDay: string, action: StatusAction) {
    if (!moveWorkout) return;
    const tapped =
      document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const { moved, athlete } = move;
    let result: MoveWorkoutResult;
    try {
      result = await moveWorkout({
        clientId: move.clientId,
        profilePublicId: athlete.profilePublicId,
        workoutPublicId: moved.workoutPublicId,
        firstDueDay: moved.firstDueDay,
        toDay,
      });
    } catch {
      result = { ok: false, reason: PROGRAM_REFUSAL.retry };
    }
    // A late answer, after another move was made: it refreshes on a success and says nothing.
    if (lastMoveRef.current?.clientId !== move.clientId) {
      if (result.ok) router.refresh();
      return;
    }
    if (!result.ok && result.reason === PROGRAM_REFUSAL.retry) {
      // The same action: the button, and its focus, stay; a tap resends the identical input. Held
      // behind a dialog, focus comes back to its trigger instead, so the alert says where it is.
      const behind = pageHeld();
      const failed = moveBackFailedText(
        { name: athlete.name, workout: moved.workout, to: moveDaySaid(toDay, today) },
        moved.toDay === moved.firstDueDay,
        behind ? action.label : undefined,
      );
      whenNoDialog(() => {
        if (lastMoveRef.current?.clientId !== move.clientId) return;
        onStatus(failed, 'alert', action);
      });
      return;
    }
    // The answered move stays `lastMove`, `said`: no button offers it again (any report without
    // its action removes the button) and `waiting` needs `phase: 'waiting'`, so a re-read never
    // re-says it. Kept, not nulled, so a line held behind a dialog can tell a newer move came.
    const said = {
      name: athlete.name,
      workout: moved.workout,
      to: moveDaySaid(toDay, today),
      past: toDay < today,
      kept: keptDaySaid(moved.toDay, today),
    };
    let line: string;
    let tone: 'status' | 'alert' = 'alert';
    let stale = false;
    let refresh = false;
    if (result.ok) {
      // Nothing to do (it was already there: another device, or this phone's own move that landed
      // after Cancel) is said as such, not "back today, not today".
      line =
        result.fromDay === result.toDay
          ? backElsewhereText(
              { ...said, to: moveDaySaid(result.toDay, today), past: result.toDay < today },
              moved.toDay === moved.firstDueDay,
            )
          : backOnText({
              ...said,
              from: moveDaySaid(result.fromDay, today),
              to: moveDaySaid(result.toDay, today),
              past: result.toDay < today,
            });
      tone = 'status';
      refresh = true;
    } else if (result.reason === PROGRAM_REFUSAL.limit_reached) {
      line = MOVE_BACK_REFUSAL_COPY.limit_reached(said);
    } else if (result.reason === PROGRAM_REFUSAL.not_scheduled && toDay === moved.firstDueDay) {
      line = MOVE_BACK_REFUSAL_COPY.not_scheduled(said);
      refresh = true;
    } else if (result.reason === PROGRAM_REFUSAL.already_on_day) {
      line = MOVE_BACK_REFUSAL_COPY.already_on_day(said);
    } else {
      line = MOVE_REFUSAL_COPY[result.reason]({ ...said, home: toDay === moved.firstDueDay }).line;
      tone = 'status';
      stale = true;
      refresh = true;
    }
    // The reload at once, even behind a dialog: an open Move a day lists the days as they are now.
    if (refresh) router.refresh();
    const at = statusSeq();
    const report = () => {
      // A newer move (made while a dialog was open) owns the bar. Otherwise a refusal is said
      // even after a dialog's own line, since it answers the parent's tap; a success only over
      // nothing newer, since the refreshed row's "Moved" lines show it.
      if (lastMoveRef.current?.clientId !== move.clientId) return;
      if (result.ok && statusSeq() !== at) return;
      if (focusStayed(tapped)) {
        const back = stale ? null : moveButtons.current.get(athlete.profilePublicId);
        (back ?? headingRef.current)?.focus();
      }
      onStatus(line, tone);
    };
    // Focus first, then the report, in one frame (as Take off): the polite line is not cut off.
    // Behind a dialog, both wait until it has closed and focus is back on its trigger; the hold's
    // own release frame is that frame, so no second frame lets a new dialog open in between.
    const behind = pageHeld();
    whenNoDialog(() => (behind ? report() : requestAnimationFrame(report)));
  }

  async function takeOffAthlete(athlete: ProgramView['athletes'][number]) {
    if (!takeOff || pending) return;
    const tapped = buttons.current.get(athlete.profilePublicId);
    setPending(athlete.profilePublicId);
    let result: Awaited<ReturnType<typeof takeOff>>;
    try {
      result = await takeOff({
        programPublicId: program.programPublicId,
        profilePublicId: athlete.profilePublicId,
      });
    } catch {
      // A dropped connection is a refusal, as Put on's (`put-on-dialog.tsx`): said, and retryable.
      result = { ok: false, reason: PROGRAM_REFUSAL.retry };
    }
    setPending(null);
    if (!result.ok && result.reason === PROGRAM_REFUSAL.not_found) {
      // The page is stale (they were taken off, the program or the athlete is gone, elsewhere): a
      // retry would refuse again. Fetch the page, as Put on does, and say nothing was done. Focus
      // goes to the section, since the row may leave with the refresh.
      if (focusStayed(tapped)) headingRef.current?.focus();
      onStatus(BUILDER_COPY.takeOffStale);
      router.refresh();
      return;
    }
    if (!result.ok) {
      if (focusStayed(tapped)) buttons.current.get(athlete.profilePublicId)?.focus();
      onStatus(takeOffFailedText(athlete.name), 'alert');
      return;
    }
    // What Take off did, from its answer (C15): a last day means they stay listed until then; none
    // means they never started and leave the list (a start dated today included).
    const started = result.lastDay !== null;
    requestAnimationFrame(() => {
      const row = started ? rows.current.get(athlete.profilePublicId) : null;
      if (focusStayed(tapped)) (row ?? headingRef.current)?.focus();
      onStatus(takenOffText(athlete.name, program.name, started));
    });
  }

  /** Take off, when wired and they have no last day yet. */
  const takeOffButton = (athlete: ProgramView['athletes'][number]) =>
    takeOff && athlete.lastDay === null ? (
      <Button
        ref={(node) => {
          if (node) buttons.current.set(athlete.profilePublicId, node);
          else buttons.current.delete(athlete.profilePublicId);
        }}
        variant="ghost"
        className={`shrink-0 ${PENDING_CLASS}`}
        aria-label={
          pending === athlete.profilePublicId
            ? takingOffLabel(athlete.name)
            : takeOffLabel(athlete.name)
        }
        // One Take off at a time: every button says so while one is pending.
        aria-disabled={pending !== null || undefined}
        onClick={() => takeOffAthlete(athlete)}
      >
        {pending === athlete.profilePublicId ? BUILDER_COPY.takingOff : BUILDER_COPY.takeOff}
      </Button>
    ) : null;
  // A first move's line, once the re-read decides it (or the wait runs out).
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setTimedOut(waiting.clientId), MOVE_BACK_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  const sayWaiting = useEffectEvent((move: LastMove, kind: 'yes' | 'no') => {
    keepLastMove((was) => (was?.clientId === move.clientId ? { ...was, phase: 'said' } : was));
    const offer: MoveBackOffer = kind === 'yes' ? { kind, toDay: move.moved.fromDay } : { kind };
    // Never over a newer message (a Rename, a week edit's refusal, another move), nor behind a
    // dialog (Put on, Copy): held until it closes, then said only if nothing was said meanwhile.
    whenNoDialog(() => {
      if (statusSeq() === move.seq) sayMove(move, offer);
    });
  });
  useEffect(() => {
    if (waiting && (waitingOffer === 'yes' || waitingOffer === 'no'))
      sayWaiting(waiting, waitingOffer);
  }, [waiting, waitingOffer]);

  /** The row's "Moved" lines: only moved entries, the workout's own day first (P2b). */
  const movedLines = (athlete: ProgramView['athletes'][number]) => {
    const list = movedOn(athlete.occurrences, programPublicId, today);
    if (!list.length) return null;
    return (
      <ul className="flex flex-col">
        {list.map((o) => {
          const { lead, spokenTo, now } = movedRowParts(o);
          return (
            <li
              key={occurrenceKey(o)}
              className={`text-muted-foreground text-sm ${NAME_WRAP_CLASS}`}
            >
              {lead}
              <span aria-hidden="true"> → </span>
              <span className="sr-only">{spokenTo}</span>
              {now}
            </li>
          );
        })}
      </ul>
    );
  };
  /** Move a day: wired, started, and no last day (the prototype's `cur`, no `tail.to`). */
  const canMove = (athlete: ProgramView['athletes'][number]) =>
    !!moveWorkout && athlete.since <= program.today && athlete.lastDay === null;

  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-3">
      <h2
        id={HEADING_ID}
        ref={headingRef}
        tabIndex={-1}
        className={`rounded-sm text-lg font-semibold ${FOCUS_TARGET_CLASS}`}
      >
        {BUILDER_COPY.whosOnIt}
      </h2>
      {program.athletes.length ? (
        <ul className="flex flex-col gap-2">
          {program.athletes.map((athlete) => (
            <li
              key={athlete.profilePublicId}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-4 py-2',
                canMove(athlete) && 'flex-wrap',
              )}
            >
              <div
                ref={(node) => {
                  if (node) rows.current.set(athlete.profilePublicId, node);
                  else rows.current.delete(athlete.profilePublicId);
                }}
                tabIndex={-1}
                className={`flex min-w-0 flex-1 flex-col rounded-sm ${FOCUS_TARGET_CLASS}`}
              >
                <BuilderLink
                  href={athletePath(athlete.profilePublicId)}
                  className={cn(
                    INLINE_LINK_CLASS,
                    // NAME_WRAP_CLASS first: its min-w-0 would otherwise win the merge and drop the
                    // 44px minimum width a one-letter name needs.
                    NAME_WRAP_CLASS,
                    'min-w-11 max-w-full self-start font-medium hover:decoration-2',
                  )}
                >
                  {athlete.name}
                </BuilderLink>
                <span className={`text-muted-foreground text-sm ${NAME_WRAP_CLASS}`}>
                  {athleteHint(athlete, program.today)}
                </span>
                {movedLines(athlete)}
              </div>
              {canMove(athlete) ? (
                // Their own line under the name: at 360px the two buttons leave a name ~109px.
                <div className="flex basis-full flex-wrap items-center justify-between gap-x-6 gap-y-4 sm:basis-auto">
                  <Button
                    ref={(node) => {
                      if (node) moveButtons.current.set(athlete.profilePublicId, node);
                      else moveButtons.current.delete(athlete.profilePublicId);
                    }}
                    variant="ghost"
                    className="shrink-0"
                    aria-label={moveADayLabel(athlete.name)}
                    onClick={(event) => {
                      moveTrigger.current = event.currentTarget;
                      // A first move's line still waiting is not said over the open sheet.
                      keepLastMove((was) =>
                        was?.phase === 'waiting' ? { ...was, phase: 'said' } : was,
                      );
                      setMoveFor({ profilePublicId: athlete.profilePublicId, name: athlete.name });
                      setMoveOpen(true);
                    }}
                  >
                    {MOVE_COPY.moveADay}
                  </Button>
                  {takeOffButton(athlete)}
                </div>
              ) : (
                takeOffButton(athlete)
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">{BUILDER_COPY.noOneOnIt}</p>
      )}
      {moveWorkout && moveFor ? (
        <MoveDaySheet
          key={moveFor.profilePublicId}
          open={moveOpen}
          onOpenChange={setMoveOpen}
          returnFocusTo={moveTrigger}
          staleFocusTo={headingRef}
          athlete={moveFor}
          today={program.today}
          occurrences={moving?.occurrences}
          from={{ programPublicId: program.programPublicId }}
          moveWorkout={moveWorkout}
          onDone={(done) => moveDone(done, moveFor)}
        />
      ) : null}
      {putOn ? (
        <PutOn
          program={program}
          putOn={putOn}
          takeOffWired={!!takeOff}
          chooseDays={chooseDays}
          startedFrom={startedFrom}
          onStatus={onStatus}
        />
      ) : null}
    </section>
  );
}
