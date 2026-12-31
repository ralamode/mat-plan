'use client';

import {
  MOVE_REASON_LABELS,
  MOVE_REASONS,
  newId,
  PROGRAM_REFUSAL,
  type MoveReason,
  type MoveWorkout,
  type MoveWorkoutResult,
  type Occurrence,
} from '@mat-plan/shared';
import { useRouter } from 'next/navigation';
import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import { FieldLabel } from '@/components/ui/field-label';
import { Sheet } from '@/components/ui/sheet';
import { SheetFormFooter } from '@/components/ui/sheet-form-footer';
import { focusField, useAttempt } from '@/components/ui/use-attempt';
import { INPUT_CLASS, NAME_WRAP_CLASS } from '@/lib/constants';
import { cn } from '@/lib/utils';

import {
  alreadyHasText,
  alreadyMovedText,
  earlierReasonText,
  hasLoggedText,
  hasWorkoutsText,
  hereNowText,
  homeNotOfferedText,
  lostDayGoneText,
  lostDayHereText,
  lostDayText,
  lostWorkoutText,
  MOVE_REFUSAL_COPY,
  MOVE_SHEET_COPY,
  moveActionText,
  moveDayLabel,
  keptDaySaid,
  moveDaySaid,
  movedFromText,
  movedText,
  moveLeadText,
  moveSheetTitle,
  notHereToMoveText,
  notListedYetText,
  nothingToMoveText,
  onlyThisText,
  reasonLeadText,
  startedStaysText,
  staysOnText,
  tooOldText,
  whichLabel,
  dueAgainText,
  missedSheetTitle,
  noMissedLeftText,
} from '../move-copy';
import {
  homeMarkKey,
  isHome,
  isMoved,
  isDueAgain,
  isLastDayToMove,
  NO_REFUSALS,
  occurrenceKey,
  stillOn,
  targetRows,
  whichEntries,
  type MoveFrom,
  type Refused,
  type TargetRow,
} from './move-day-model';

export type MoveDaySheetProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Where focus goes when the sheet closes after a success or a Cancel: the trigger. */
  returnFocusTo: RefObject<HTMLElement | null>;
  /** Where it goes after a stale answer, since the row may leave with the refresh: the heading. */
  staleFocusTo: RefObject<HTMLElement | null>;
  athlete: { profilePublicId: string; name: string };
  /** The view's ISO day. */
  today: string;
  /** The athlete's whole list, every program: a destination row counts the whole day. Absent: not known yet. */
  occurrences: readonly Occurrence[] | undefined;
  /** One program's entries (program page), one occurrence, fixed (the day card), or what was missed. */
  from: MoveFrom;
  moveWorkout: (input: MoveWorkout) => Promise<MoveWorkoutResult>;
  /**
   * Called from `Sheet`'s `onReturned`, once focus is back: the caller says the line. `moved` is set
   * on every success that moved the workout (`fromDay !== toDay`): what the caller needs to offer
   * Move back (`moveBackOffer`) and to word its own line (P2b).
   */
  onDone(done: SheetDone): void;
  /** The sheet closed with nothing to say (Cancel, Escape), once focus is back. */
  onCancelled?(): void;
};

/** A success that moved the workout: the request's occurrence, its name and the receipt's days. */
export type SheetMoved = {
  workoutPublicId: string;
  firstDueDay: string;
  workout: string;
  fromDay: string;
  toDay: string;
};
export type SheetDone = { line: string; stale: boolean; moved?: SheetMoved };

/** A row's hint under "Move to". */
function targetText(row: TargetRow, picked: Occurrence): string {
  switch (row.kind) {
    case 'here':
      return hereNowText(picked.name);
    case 'already_has':
      return alreadyHasText(picked.name);
    case 'home_not_offered':
      return homeNotOfferedText(picked.name);
    case 'refused':
      return row.refusedLine ?? '';
    case 'home':
      return MOVE_SHEET_COPY.target.home;
    case 'full':
      return MOVE_SHEET_COPY.target.full;
    case 'rest':
      return MOVE_SHEET_COPY.target.rest;
    case 'started_on':
      return hasLoggedText(row.workouts);
    case 'has':
      return hasWorkoutsText(row.workouts);
  }
}

const RADIO_ROW_CLASS =
  'flex min-h-11 items-start gap-3 rounded-lg border px-3 py-2 has-[:checked]:border-foreground';
const TEXT_ROW_CLASS = `text-muted-foreground rounded-lg px-3 py-2 text-sm ${NAME_WRAP_CLASS}`;

/**
 * **Move day** (BETA1-G1 P2a; spec P2, P3; the prototype's `moveSheet`): move one of an athlete's
 * coming workouts to another day this week or next. One component, crossing 1's interface: the
 * program page opens it from an athlete's row with a program's `from`; the day card opens it
 * with one occurrence fixed. The rules are `./move-day-model`; the guide's invariants say which.
 *
 * - **It offers no choice the write is sure to refuse**: such an entry or day is text saying why
 *   (prototype A-01). The two refusals the list cannot predict mark the day and keep the sheet open.
 * - **One `clientId` per attempt**: renewed on opening, on any change of workout, day or reason,
 *   and after any answer but a retry (or a throw), which resends the identical input.
 * - **A stale answer** closes, refreshes and sends focus to `staleFocusTo`; the line is said from
 *   `onReturned` (`onDone`), never in the closing tick, while the page is still `aria-hidden`.
 */
export function MoveDaySheet({
  open,
  onOpenChange,
  returnFocusTo,
  staleFocusTo,
  athlete,
  today,
  occurrences,
  from,
  moveWorkout,
  onDone,
  onCancelled,
}: MoveDaySheetProps) {
  const router = useRouter();
  const ids = useId();
  const formId = `${ids}-form`;
  const messageId = `${ids}-message`;
  const whichErrorId = `${ids}-which-error`;
  const toErrorId = `${ids}-to-error`;
  const reasonId = `${ids}-reason`;
  const whichRef = useRef<HTMLFieldSetElement>(null);
  const toRef = useRef<HTMLFieldSetElement>(null);

  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [toDay, setToDay] = useState<string | null>(null);
  const [reason, setReason] = useState<MoveReason | ''>('');
  const [message, setMessage] = useState('');
  const [whichError, setWhichError] = useState(false);
  const [toError, setToError] = useState(false);
  const [pending, setPending] = useState(false);
  const [refused, setRefused] = useState<Refused>(NO_REFUSALS);
  const [stale, setStale] = useState(false);
  const [clientId, setClientId] = useState(newId);
  // A Which-day pick the list took away, once said: kept so it is said once, and `pickedKey` is
  // kept too, so the one entry left is never picked in its place.
  const [droppedKey, setDroppedKey] = useState<string | null>(null);
  // A pick the list took away: the group focus goes to if it fell, and a number per loss.
  const [lost, setLost] = useState<{ seq: number; group: 'which' | 'to' } | null>(null);
  // The one line the sheet's own status may say when the footer is gone: a loss's or a mark's.
  // Compared with `message`, so any later line (a "Pick…", a cleared message) is never said there.
  const [sheetLine, setSheetLine] = useState('');
  // The group whose legend shows that line too: where focus lands after a loss or a mark.
  const [lineGroup, setLineGroup] = useState<'which' | 'to'>('to');
  const renew = () => setClientId(newId());
  const said = useRef<SheetDone | null>(null);
  const { begin, isCurrent, cancel } = useAttempt();

  // Opening clears every pick: a new attempt, nothing chosen, no marks.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPickedKey(null);
      setToDay(null);
      setReason('');
      setMessage('');
      setWhichError(false);
      setToError(false);
      setPending(false);
      setRefused(NO_REFUSALS);
      setStale(false);
      setDroppedKey(null);
      setLost(null);
      setClientId(newId());
    }
  }

  const fixed = 'workoutPublicId' in from;
  const missed = 'missedOnPrograms' in from;
  const needWhich = missed ? MOVE_SHEET_COPY.missedNeedWhich : MOVE_SHEET_COPY.needWhich;
  const entries = occurrences ? whichEntries(occurrences, from, today) : [];
  const movable = entries.flatMap((e) => (e.kind === 'movable' ? [e.occurrence] : []));
  // Not once a re-read has emptied the list: there is nothing left to pick.
  const showWhichError = whichError && movable.length > 0;
  // With exactly one entry that can move, and none picked yet, it is picked already (never a missed
  // one: which workout was missed is the person's to say). A pick the
  // rows no longer offer (the data changed under the open sheet) is dropped, never replaced by
  // another entry: that would send another workout under the same `clientId` and day.
  const picked =
    pickedKey !== null
      ? movable.find((o) => occurrenceKey(o) === pickedKey)
      : movable.length === 1 && !missed
        ? movable[0]
        : undefined;
  const rows = occurrences && picked ? targetRows(occurrences, picked, today, refused) : [];
  const to = rows.find((r) => r.day === toDay && r.choosable);
  const others = occurrences && picked ? stillOn(occurrences, picked) : [];
  const noDayLeft = !!picked && !rows.some((r) => r.choosable);
  const showFooter = !!occurrences && movable.length > 0 && !(noDayLeft && movable.length === 1);

  const firstRadio = (fieldset: HTMLFieldSetElement | null) =>
    fieldset?.querySelector<HTMLInputElement>('input[type="radio"]') ?? null;
  const dialogOf = () => document.getElementById(formId)?.closest<HTMLElement>('[role="dialog"]');
  /**
   * Focus into a group whose choice just went: its first radio, else Which day's, else the sheet's
   * Close (no radio left means no footer, and its Close is the sheet's last button). Never the
   * dialog itself, where Radix puts focus when the focused node leaves.
   */
  function focusGroup(group: 'which' | 'to') {
    focusField(
      firstRadio(group === 'to' ? toRef.current : whichRef.current) ??
        firstRadio(whichRef.current) ??
        Array.from(dialogOf()?.querySelectorAll<HTMLElement>('button') ?? []).at(-1),
    );
  }

  // A refresh under the open sheet (a Move back's answer, another phone) can take a pick away: the
  // picked workout stops being movable, or the picked day stops being a choice. The pick is dropped
  // and said, with the reason its row now shows. Not while a move is in flight (its answer decides,
  // and this runs once it ends), and not over an absent list ("not known yet" is its own line).
  // Not on the render that opens it either: the reset above is queued, and this still reads the
  // last opening's picks.
  if (open && open === wasOpen && occurrences && !pending) {
    if (pickedKey !== null && !picked && droppedKey !== pickedKey) {
      const entry = entries.find((e) => occurrenceKey(e.occurrence) === pickedKey);
      const line = lostWorkoutText(
        entry && entry.kind !== 'movable'
          ? { kind: entry.kind, workout: entry.occurrence.name }
          : { kind: 'gone' },
        movable.length > 0,
        needWhich,
      );
      setDroppedKey(pickedKey);
      setToDay(null);
      setToError(false);
      setMessage(line);
      setSheetLine(line);
      setLineGroup('which');
      setLost((was) => ({ seq: (was?.seq ?? 0) + 1, group: 'which' }));
      renew();
    } else if (picked && toDay !== null && !to) {
      const row = rows.find((r) => r.day === toDay);
      const label = moveDayLabel(toDay, today);
      const more = rows.some((r) => r.choosable);
      const line = !row
        ? lostDayGoneText(label, more)
        : row.kind === 'here'
          ? lostDayHereText(picked.name, toDay, today)
          : lostDayText(label, targetText(row, picked), more);
      setToDay(null);
      setToError(false);
      setMessage(line);
      setSheetLine(line);
      setLineGroup('to');
      setLost((was) => ({ seq: (was?.seq ?? 0) + 1, group: 'to' }));
      renew();
    }
  }

  // Focus only if it fell (its radio left the page; Radix then focuses the dialog itself, or the
  // browser `<body>`). A person on another control (the reason, Cancel) keeps it. Once per loss.
  // Kept, it is not moved, but the footer's line is scrolled into view: under the Sheet's compact
  // layout (a phone held sideways) the footer scrolls with the list and can sit below it. Pinned,
  // the line is already in view and `nearest` scrolls nothing; then the focused control is brought
  // back into view, so it wins when both cannot fit. Not while the reason select has focus: its
  // native picker may be open, and the line sits just below it.
  const focusedLoss = useRef(0);
  useLayoutEffect(() => {
    if (!lost) {
      focusedLoss.current = 0; // a reopen numbers its losses from 1 again
      return;
    }
    if (focusedLoss.current === lost.seq) return;
    focusedLoss.current = lost.seq;
    const dialog = dialogOf();
    const active = document.activeElement;
    if (!dialog) return;
    if (active && active !== document.body && active !== dialog) {
      if (!showFooter || active instanceof HTMLSelectElement) return;
      document.getElementById(messageId)?.scrollIntoView?.({ block: 'nearest' });
      active.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    focusGroup(lost.group);
  });

  const title =
    'workoutPublicId' in from
      ? moveSheetTitle({ workout: entries[0]?.occurrence.name ?? from.name ?? 'this workout' })
      : missed
        ? missedSheetTitle(athlete.name)
        : moveSheetTitle({ name: athlete.name });

  const dueAgain = (o: Occurrence) => isDueAgain(occurrences ?? [], o, today);
  /** Under a missed entry: its program when there are several, then what helps to choose. */
  const missedHints = (o: Occurrence) => [
    'missedOnPrograms' in from && from.missedOnPrograms.length > 1 && o.programName !== o.name
      ? o.programName
      : null,
    dueAgain(o) ? MOVE_SHEET_COPY.dueAgain : null,
    isLastDayToMove(o, today) ? MOVE_SHEET_COPY.lastDay : null,
  ];

  function pickWorkout(key: string) {
    setPickedKey(key);
    setDroppedKey(null);
    setToDay(null);
    setMessage('');
    setWhichError(false);
    setToError(false);
    renew();
  }

  function pickDay(day: string) {
    // A pre-picked entry becomes an explicit pick once a day is chosen for it, and a workout said
    // as dropped that came back can be dropped (and said) again.
    if (picked) setPickedKey(occurrenceKey(picked));
    setDroppedKey(null);
    setToDay(day);
    setMessage('');
    setToError(false);
    renew();
  }

  function close() {
    cancel();
    onOpenChange(false);
  }

  async function move() {
    if (pending) return;
    if (!picked) {
      setWhichError(true);
      setMessage(needWhich);
      return focusField(firstRadio(whichRef.current));
    }
    if (!to) {
      setToError(true);
      setMessage(MOVE_SHEET_COPY.needTo);
      return focusField(firstRadio(toRef.current));
    }
    const input: MoveWorkout = {
      clientId,
      profilePublicId: athlete.profilePublicId,
      workoutPublicId: picked.workoutPublicId,
      firstDueDay: picked.firstDueDay,
      toDay: to.day,
      ...(reason ? { reason } : {}),
    };
    const mine = begin();
    setPending(true);
    setMessage('');
    let result: MoveWorkoutResult;
    try {
      result = await moveWorkout(input);
    } catch {
      // A dropped connection is a retry: the same input, so the writer's replay answers it once.
      result = { ok: false, reason: PROGRAM_REFUSAL.retry };
    }
    if (!isCurrent(mine)) {
      // Cancelled while it was in flight: a stored move still refreshes the page, and says nothing.
      if (result.ok) router.refresh();
      return;
    }
    setPending(false);
    if (result.ok) {
      said.current = {
        line: movedText(
          {
            workout: picked.name,
            fromDay: result.fromDay,
            toDay: result.toDay,
            firstDueDay: picked.firstDueDay,
            today,
          },
          !!reason,
        ),
        stale: false,
        ...(result.fromDay === result.toDay
          ? {}
          : {
              moved: {
                workoutPublicId: picked.workoutPublicId,
                firstDueDay: picked.firstDueDay,
                workout: picked.name,
                fromDay: result.fromDay,
                toDay: result.toDay,
              },
            }),
      };
      onOpenChange(false);
      router.refresh();
      return;
    }
    const answer = MOVE_REFUSAL_COPY[result.reason]({
      name: athlete.name,
      workout: picked.name,
      to: moveDaySaid(to.day, today),
      kept: keptDaySaid(picked.onDay, today),
      home: isHome(picked, to.day),
    });
    if (answer.then === 'stay') {
      // The input is kept whole, `clientId` included: a retry is the same request.
      setMessage(answer.line);
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>(`button[type="submit"][form="${formId}"]`)?.focus(),
      );
      return;
    }
    renew();
    if (answer.then === 'mark') {
      const day = to.day;
      // Committed before focus moves: a frame-deferred focus could land on the refused day's radio
      // before the re-render turns it into text, and focus would fall out of the list with it.
      flushSync(() => {
        setRefused((was) =>
          isHome(picked, day)
            ? { ...was, homes: new Map(was.homes).set(homeMarkKey(picked, day), answer.line) }
            : { ...was, days: new Map(was.days).set(day, answer.line) },
        );
        setToDay(null);
        setMessage(answer.line);
        setSheetLine(answer.line);
        setLineGroup('to');
      });
      // The last open day marked: no radio is left in Move to, and with one entry no footer either.
      focusGroup('to');
      return;
    }
    // Stale: the page reloads to the truth; focus goes to the section, since the row may leave.
    setStale(true);
    said.current = { line: answer.line, stale: true };
    onOpenChange(false);
    router.refresh();
  }

  // The line a loss or a mark wrote, shown again under its group's legend, where focus lands and is
  // centred (`focusField`): on a phone held sideways the footer that says it can be off screen.
  // Hidden from screen readers, which hear it once from the footer's (or the sheet's) live region.
  // With no day left in Move to, `focusGroup('to')` lands in Which day, so the line goes there too.
  // The fixed sheet has no Which day list: its line stays beside Move to's "no day left".
  const shownIn = lineGroup === 'to' && noDayLeft && !fixed ? 'which' : lineGroup;
  const lineIn = (group: 'which' | 'to') =>
    sheetLine && message === sheetLine && shownIn === group ? (
      <p aria-hidden="true" className={`text-sm font-medium ${NAME_WRAP_CLASS}`}>
        {sheetLine}
      </p>
    ) : null;

  const whichName = `${ids}-which`;
  const toName = `${ids}-to`;
  const weeks = (['this', 'next'] as const)
    .map((week) => ({ week, rows: rows.filter((r) => r.week === week) }))
    .filter((w) => w.rows.length);

  return (
    <Sheet
      id="move-day"
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title={title}
      // With no footer, its live region is gone too: the sheet's own says a lost pick.
      status={!showFooter && message === sheetLine ? message : undefined}
      statusKey={lost?.seq}
      returnFocusTo={stale ? staleFocusTo : returnFocusTo}
      onReturned={() => {
        const done = said.current;
        said.current = null;
        if (done) onDone(done);
        else onCancelled?.();
      }}
      footer={
        showFooter ? (
          <SheetFormFooter
            formId={formId}
            messageId={messageId}
            message={message}
            lead={
              picked && to ? (
                <p className={`text-sm ${NAME_WRAP_CLASS}`}>
                  {moveLeadText(
                    athlete.name,
                    picked.name,
                    moveDaySaid(to.day, today),
                    moveDaySaid(picked.onDay, today),
                  )}
                  {reason ? ` ${reasonLeadText(reason)}` : null}
                </p>
              ) : undefined
            }
            action={
              pending
                ? MOVE_SHEET_COPY.moving
                : moveActionText(to ? moveDaySaid(to.day, today) : null)
            }
            inactive={pending}
            onCancel={close}
          />
        ) : undefined
      }
    >
      {!occurrences ? (
        <p className={NAME_WRAP_CLASS}>{notListedYetText(athlete.name)}</p>
      ) : (
        <form
          id={formId}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void move();
          }}
        >
          {missed ? <p className="text-sm">{MOVE_SHEET_COPY.missedIntro}</p> : null}
          <p className="text-muted-foreground text-sm">{MOVE_SHEET_COPY.skip}</p>

          {fixed ? (
            entries.map((e) =>
              e.kind === 'movable' ? null : (
                <p key={occurrenceKey(e.occurrence)} className={TEXT_ROW_CLASS}>
                  {e.kind === 'started'
                    ? startedStaysText(e.occurrence.name)
                    : tooOldText(e.occurrence.name, e.occurrence.firstDueDay, today)}
                </p>
              ),
            )
          ) : (
            <fieldset
              ref={whichRef}
              className="flex flex-col gap-2"
              aria-invalid={showWhichError || undefined}
              aria-describedby={showWhichError ? whichErrorId : undefined}
            >
              <legend className="mb-2 text-sm font-medium">
                {missed ? MOVE_SHEET_COPY.missedWhich : MOVE_SHEET_COPY.which}
              </legend>
              {lineIn('which')}
              {entries.map((e) => {
                const o = e.occurrence;
                const key = occurrenceKey(o);
                if (e.kind !== 'movable')
                  return (
                    <p key={key} className={TEXT_ROW_CLASS}>
                      {e.kind === 'started'
                        ? startedStaysText(o.name)
                        : tooOldText(o.name, o.firstDueDay, today)}
                    </p>
                  );
                const hintId = `${ids}-which-${key.replace(/\W/g, '')}`;
                // Named by its own words only: the wrapping label would add the hint to the name.
                const labelId = `${hintId}-label`;
                // One value drives the hint and its description, so neither shows without the other.
                const hint =
                  [
                    ...(missed ? missedHints(o) : []),
                    isMoved(o) ? movedFromText(o.firstDueDay, today) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || null;
                return (
                  <label key={key} className={RADIO_ROW_CLASS}>
                    <input
                      type="radio"
                      name={whichName}
                      value={key}
                      checked={picked !== undefined && occurrenceKey(picked) === key}
                      onChange={() => pickWorkout(key)}
                      aria-labelledby={labelId}
                      aria-describedby={hint ? hintId : undefined}
                      className="mt-1 size-4 shrink-0"
                    />
                    <span className={`flex flex-col ${NAME_WRAP_CLASS}`}>
                      <span id={labelId}>{whichLabel(o.onDay, today, o.name)}</span>
                      {hint ? (
                        <span id={hintId} className="text-muted-foreground text-sm">
                          {hint}
                        </span>
                      ) : null}
                    </span>
                  </label>
                );
              })}
              {!movable.length ? (
                <p className={NAME_WRAP_CLASS}>
                  {missed
                    ? noMissedLeftText(athlete.name)
                    : nothingToMoveText(athlete.name, entries.length > 0)}
                </p>
              ) : null}
              {showWhichError ? (
                <p id={whichErrorId} className="text-destructive text-sm">
                  {needWhich}
                </p>
              ) : null}
            </fieldset>
          )}

          {'workoutPublicId' in from && !entries.length ? (
            <p className={NAME_WRAP_CLASS}>{notHereToMoveText(from.name)}</p>
          ) : null}

          {picked ? (
            <div className={`text-sm ${NAME_WRAP_CLASS}`}>
              <p>
                {isMoved(picked)
                  ? alreadyMovedText(picked.name, picked.firstDueDay, picked.onDay, today)
                  : onlyThisText(picked.onDay, today, athlete.name, picked.name)}
              </p>
              {missed && dueAgain(picked) ? <p>{dueAgainText(picked.name)}</p> : null}
              {isMoved(picked) && picked.reason ? <p>{earlierReasonText(picked.reason)}</p> : null}
            </div>
          ) : null}

          {picked ? (
            <fieldset
              ref={toRef}
              className="flex flex-col gap-2"
              aria-invalid={toError || undefined}
              aria-describedby={toError ? toErrorId : undefined}
            >
              <legend className="mb-2 text-sm font-medium">{MOVE_SHEET_COPY.to}</legend>
              {lineIn('to')}
              {weeks.map(({ week, rows: inWeek }) => (
                <div key={week} className="flex flex-col gap-2">
                  <h3 className="text-muted-foreground text-sm font-medium">
                    {week === 'this' ? MOVE_SHEET_COPY.thisWeek : MOVE_SHEET_COPY.nextWeek}
                  </h3>
                  {inWeek.map((row) => {
                    const label = moveDayLabel(row.day, today);
                    const text = targetText(row, picked);
                    if (!row.choosable)
                      return (
                        <p key={row.day} className={TEXT_ROW_CLASS}>
                          <span className="text-foreground font-medium">{label}</span> · {text}
                        </p>
                      );
                    const hintId = `${ids}-to-${row.day}`;
                    return (
                      <label key={row.day} className={RADIO_ROW_CLASS}>
                        <input
                          type="radio"
                          name={toName}
                          value={row.day}
                          checked={to?.day === row.day}
                          onChange={() => pickDay(row.day)}
                          aria-labelledby={`${hintId}-label`}
                          aria-describedby={hintId}
                          className="mt-1 size-4 shrink-0"
                        />
                        <span className={`flex flex-col ${NAME_WRAP_CLASS}`}>
                          <span id={`${hintId}-label`}>{label}</span>
                          <span id={hintId} className="text-muted-foreground text-sm">
                            {text}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ))}
              {noDayLeft ? <p className={NAME_WRAP_CLASS}>{MOVE_SHEET_COPY.noDayLeft}</p> : null}
              {toError ? (
                <p id={toErrorId} className="text-destructive text-sm">
                  {MOVE_SHEET_COPY.needTo}
                </p>
              ) : null}
            </fieldset>
          ) : null}

          {picked && others.length ? (
            <p className={cn('text-sm', NAME_WRAP_CLASS)}>
              {staysOnText(others, picked.onDay, today)}
            </p>
          ) : null}

          {showFooter ? (
            <div className="flex flex-col gap-1">
              <FieldLabel htmlFor={reasonId}>
                {MOVE_SHEET_COPY.reason}{' '}
                <span className="text-muted-foreground font-normal">
                  {MOVE_SHEET_COPY.optional}
                </span>
              </FieldLabel>
              <select
                id={reasonId}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value as MoveReason | '');
                  renew();
                }}
                className={`${INPUT_CLASS} w-full min-w-0`}
              >
                <option value="">{MOVE_SHEET_COPY.noReason}</option>
                {MOVE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {MOVE_REASON_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </form>
      )}
    </Sheet>
  );
}
