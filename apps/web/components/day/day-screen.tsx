'use client';

import { isoDayDiff, MOVE_REASON_LABELS, type DayActions, type DayPlan } from '@mat-plan/shared';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';

import { Announcer } from '@/components/ui/announcer';
import { Callout } from '@/components/ui/callout';
import type { MovementPickerProps } from '@/components/movements/movement-picker';
import { NAME_WRAP_CLASS, NOTICE_CLASS } from '@/lib/constants';
import { dayOnPage, deviceToday } from '@/lib/date';
import { endEarlyTaps } from '@/lib/early-tap';
import { cn } from '@/lib/utils';

import { type Announcement, nextAnnouncements } from './announcements';
import { DayContext, type DayContextValue } from './day-context';
import { DAY_COPY } from './day-copy';
import { ExtrasSection, type LoadItems } from './extras-section';
import { nothingLoggedNotice, restNotice } from './day-notices';
import { MoveBackLine } from './move-back-line';
import { MovedAwayNotice } from './moved-line';
import type { RowWriteKind } from './row-values';
import { shownProgress } from './shown-progress';
import { rowIsIn, workoutKeyOf } from './use-row';
import { DayMoveContext, useMoveToast } from './use-move-toast';
import { useReports } from './use-reports';
import { WorkoutCard } from './workout-card';

/**
 * One athlete's workouts for one day (FAM-1 lane C; plan §4, §8 "Today", "A ✓ that fails", "A
 * closed day"). Step 13 builds the workout cards and the single rows (Check, Duration, Count) with
 * their ✓; 13b adds set rows and look-ahead, 13d the program line and the notices.
 *
 * **A section of the day page, not the page.** The page keeps its own `<h1>` and composes
 * Bodyweight and Life (lane S's sections) before this one, so the heading here is an `<h2>`,
 * read by a screen reader and not shown, as v12 shows none.
 *
 * A member of `actions` that is `undefined` is an action the route has not wired yet: the screen
 * hides its control (plan §6). `amendRow` arrived at step 12d, `reorderPrograms` at 15c.
 *
 * **Everything a row remembers is keyed by athlete and day** (`DayBody`'s key): typed text, a
 * failure, an un-tick token. The page moves between days on one mount, and a workout has the same
 * ids every week, so without the key a failure on Monday would show on Tuesday.
 */
export type DayScreenProps = {
  plan: DayPlan;
  actions: DayActions;
  /**
   * **The card's Move day control** (Beta 1 crossing 1; chunk 3a L1-3): one element, which each
   * card that can move renders inside `WorkoutOccurrenceContext` (`./workout-occurrence`). The day
   * page hands it in (`app/p/[profileId]/move-day-control.tsx`); omitted, no card shows the line.
   */
  moveControl?: ReactNode;
  /** Today's page only: the way to a workout missed on an earlier day, above the first card. */
  missedControl?: ReactNode;
  /** The section's heading, where focus goes when the control a sheet opened from has left. */
  headingRef?: Ref<HTMLHeadingElement>;
  /**
   * Whether a workout's card offers `moveControl` at all. The page says no for one that is already on
   * every other day it could move to (due every day), whose sheet would list no choice. Omitted, all do.
   */
  offersMove?: (workoutPublicId: string) => boolean;
  /**
   * **Reads what "Add an extra"'s picker lists** (Beta 1 crossing 3; BETA1-G1 2w8): the household's
   * movements, as the program builder's picker lists them, on the first tap of Add. A read and not
   * data, because every ✓ would send several hundred rows again. `LiveDayScreen` binds the route's;
   * the preview hands in its fixture. Omitted, no extra can be picked, so "Add an extra" shows only
   * when both this and `actions.addExtra` are handed in.
   */
  loadItems?: LoadItems;
  /**
   * "How to" for a library row in that picker (CAT-3 P16). A function, so the live page (a Server
   * Component) cannot pass it: `LiveDayScreen` binds the loader.
   */
  howTo?: MovementPickerProps['howTo'];
  /**
   * **An empty reps field copies the set before** (L4; chunk 3a § L1-2, ruling
   * lane/day-page/l1-2-copies-reps): its placeholder, the ✓'s predicted value and the "as set n"
   * line follow `rowCopy`. Unset, the screen behaves as before (the prescription's reps). The live
   * page passes it since chunk 2c, whose commit wired `rowCopy` into the day writer: what the screen
   * shows is what the ✓ stores, so never set or drop it apart from the writer's copy. Reps only, never a load.
   */
  copiesReps?: boolean;
};

/**
 * 🔴 **Pins the viewed day in the URL before a write, once the device's day has moved past the
 * page's** (FAM-1 12c; UX panel, all three lenses). On the bare path (`/p/<id>`, no `?d=`) the page
 * renders "today". A ✓ just after local midnight re-renders the page in the action's own response
 * (`revalidatePath`), which would compute the NEW today, remount the screen on it and lose every
 * typed number and failure mid-workout. Pinning AFTER the first write is too late: that write's
 * response is the jump. So the pin goes on just before the send, and only when midnight has passed
 * (the device's local day is after `plan.today`); a tab that never crossed midnight keeps its bare
 * URL, so tomorrow morning it opens on tomorrow. `replaceState` is synced into Next's router, so no
 * navigation happens, and a Server Action's revalidated render reads the replaced URL
 * (`e2e/day-page.spec.ts`, the PROBE test). ⚠️ The first argument must stay `null`: Next syncs its
 * router only for a call that does not carry its own `__NA` state
 * (`next/dist/client/components/app-router.js`), so passing `window.history.state` would skip the sync.
 */
export function pinDayBeforeWrite(plan: Pick<DayPlan, 'day' | 'today'>): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  // Already names the day shown. Any other `?d=` (a malformed one, or a future day the page
  // replaced with today) would re-resolve to another day after midnight, so it is replaced too.
  if (url.searchParams.get('d') === plan.day) return;
  // Only once midnight has PASSED: a device behind the page's zone (a first visit on the fallback
  // zone, a trip) would otherwise pin a day that is about to be the past or the future.
  if (isoDayDiff(deviceToday(), plan.today) <= 0) return;
  url.searchParams.set('d', plan.day);
  window.history.replaceState(null, '', url);
}

/** Each of the screen's writes, pinning the day first (`pinDayBeforeWrite`). */
function pinned(actions: DayActions, plan: Pick<DayPlan, 'day' | 'today'>): DayActions {
  const pin = () => pinDayBeforeWrite(plan);
  return {
    logRow: (input) => (pin(), actions.logRow(input)),
    untickRow: (input) => (pin(), actions.untickRow(input)),
    retickRow: (input) => (pin(), actions.retickRow(input)),
    ...(actions.amendRow ? { amendRow: (input) => (pin(), actions.amendRow!(input)) } : {}),
    ...(actions.reorderPrograms ? { reorderPrograms: actions.reorderPrograms } : {}),
    ...(actions.moveWorkout
      ? { moveWorkout: (input) => (pin(), actions.moveWorkout!(input)) }
      : {}),
    // Extras (L11, chunk 3a L1-4): each only when the route hands it in, so its control stays hidden.
    ...(actions.addExtra ? { addExtra: (input) => (pin(), actions.addExtra!(input)) } : {}),
    ...(actions.removeExtra
      ? { removeExtra: (input) => (pin(), actions.removeExtra!(input)) }
      : {}),
    ...(actions.restoreExtra
      ? { restoreExtra: (input) => (pin(), actions.restoreExtra!(input)) }
      : {}),
  };
}

export function DayScreen(props: DayScreenProps) {
  return <DayBody key={`${props.plan.profilePublicId}/${props.plan.day}`} {...props} />;
}

function DayBody({
  plan,
  actions,
  moveControl,
  missedControl,
  headingRef,
  offersMove,
  loadItems,
  howTo,
  copiesReps = false,
}: DayScreenProps) {
  const router = useRouter();
  const headingId = useId();
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const [closed, setClosed] = useState(false);
  // The device's day when this day was opened: a different one at a tap means midnight has passed.
  const [openedOn] = useState(deviceToday);
  // One keyed node per sentence (`announcements.ts`): a new key each call, so the same sentence
  // twice in a row is a new node and is read twice.
  const [said, setSaid] = useState<{ held: Announcement[]; n: number }>({ held: [], n: 0 });
  const closedRef = useRef<HTMLDivElement>(null);
  // After the rows' own layout effects, which take over the taps already kept (`use-early-input.ts`).
  useLayoutEffect(endEarlyTaps, []);

  // A row's effect depends on these, so each keeps one identity for the life of the day.
  const setRowFailed = useCallback(
    (rowKey: string, isFailed: boolean) => setFailed((was) => toggled(was, rowKey, isFailed)),
    [],
  );
  // Each row's write in flight, by kind: a ✓ or un-tick also holds its workout's "Done ✓".
  const [inFlight, setRowWrite] = useReports<string, RowWriteKind>();
  const setRowPending = useCallback(
    (rowKey: string, write: RowWriteKind | null) => setRowWrite(rowKey, write ?? undefined),
    [setRowWrite],
  );
  // PERF-3 1b: what each row shows (logged or not), so a workout's count follows its rows at the
  // tap (`shownProgress`). Only the stable setter goes in the context: a report re-renders this
  // section and the one workout whose numbers changed, never every row.
  const [shown, setRowShown] = useReports<string, boolean>();
  // The rows that hold a stored entry this visit, so a workout is "started" once a write landed, not
  // at the tap (a ✓ that fails stored nothing).
  const [stored, setStored] = useState<ReadonlySet<string>>(() => new Set());
  const setRowStored = useCallback(
    (rowKey: string) => setStored((was) => toggled(was, rowKey, true)),
    [],
  );
  // 12c-iii: work typed or added but not saved, which "Collapse" must never hide.
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());
  const setRowBusy = useCallback(
    (rowKey: string, isBusy: boolean) => setBusy((was) => toggled(was, rowKey, isBusy)),
    [],
  );

  // 🔴 **A ✓ still waiting to send is lost if the page is left** (FAM-1 12c; maintainer,
  // 2026-11-17: "Warn + record"). The browser's own leave-page prompt, while any write is in flight.
  // ⚠️ iOS Safari ignores `beforeunload`, and switching athlete is an in-app navigation, which no
  // prompt covers: a write that fails after the screen has gone is not reported, and the row reads
  // un-ticked when the athlete is opened again (recorded in the day-page guide).
  const writing = inFlight.size > 0;
  useEffect(() => {
    if (!writing) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Browsers before Chrome 119 ask only when this is set.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [writing]);

  // The ✓ that met `closed_day` is gone, so focus would drop to the page: it goes to the notice.
  useEffect(() => {
    if (closed) closedRef.current?.focus();
  }, [closed]);

  // One object per change of what it holds. With the cards memoised, an announce or a failure
  // re-renders this section and the cards whose props changed, not every row (13b brings dozens).
  const readOnly = !plan.writable || closed;
  const { day: viewedDay, today } = plan;
  const day: DayContextValue = useMemo(
    () => ({
      profilePublicId: plan.profilePublicId,
      day: viewedDay,
      actions: pinned(actions, { day: viewedDay, today }),
      readOnly,
      copiesReps,
      announce: (text, kind = 'local') => {
        const now = performance.now();
        setSaid((was) => ({
          held: nextAnnouncements(was.held, text, kind, was.n + 1, now),
          n: was.n + 1,
        }));
      },
      setRowFailed,
      setRowPending,
      setRowShown,
      setRowBusy,
      setRowStored,
      // The notice takes focus, which reads it; the live region would say it a second time.
      closeDay: () => setClosed(true),
      pinDay: () => {
        pinDayBeforeWrite({ day: viewedDay, today });
        return deviceToday() !== openedOn;
      },
      // A reload after midnight would show the new today: the day is pinned first (a `closed_day`
      // two midnights on reloads too, UX panel 12c).
      reload: () => {
        pinDayBeforeWrite({ day: viewedDay, today });
        router.refresh();
      },
    }),
    [
      plan.profilePublicId,
      viewedDay,
      today,
      openedOn,
      actions,
      readOnly,
      copiesReps,
      setRowFailed,
      setRowPending,
      setRowShown,
      setRowBusy,
      setRowStored,
      router,
    ],
  );

  // P2: the line after a move from a card, with Move back (L1-3b). Its writes are the day's.
  const { announce, reload, actions: dayActions } = day;
  const move = useMoveToast({ plan, actions: dayActions, announce, reload });

  const many = plan.programs.length > 1;
  const rest = restNotice(plan);
  const nothingLogged = nothingLoggedNotice(plan);
  const programName = (id: string | null) =>
    (many && plan.programs.find((p) => p.programPublicId === id)?.name) || null;
  const staysText = DAY_COPY.stays(plan.day, plan.today);
  const notSavedIn = (workoutKey: string) =>
    [...failed].filter((key) => rowIsIn(workoutKey, key)).length;
  // A write in flight, a Change typed and not saved, or an added set not ticked (12c-iii §4).
  const busyIn = (workoutKey: string) =>
    [...inFlight.keys(), ...busy].some((key) => rowIsIn(workoutKey, key));
  const storedIn = (workoutKey: string) => [...stored].some((key) => rowIsIn(workoutKey, key));

  return (
    <DayContext value={day}>
      <DayMoveContext value={move.context}>
        <section aria-labelledby={headingId} className="flex flex-col gap-4">
          <h2 id={headingId} ref={headingRef} tabIndex={-1} className="sr-only">
            {DAY_COPY.heading}
          </h2>
          {closed ? (
            <Callout ref={closedRef} messageId={`${headingId}-closed`} message={DAY_COPY.closed} />
          ) : null}
          {/* The prototype's order: the change line, anything moved away, the rest line, then the
            cards (P2, P4). */}
          {move.line ? <MoveBackLine line={move.line} /> : null}
          <MovedAwayNotice plan={plan} programName={programName} />
          {rest ? (
            <p
              className={cn(
                rest.allRest ? NOTICE_CLASS : 'text-muted-foreground text-sm',
                NAME_WRAP_CLASS,
              )}
            >
              {rest.text}
            </p>
          ) : null}
          {/* The notice box, as the all-rest line: it is then the only thing in the section. */}
          {nothingLogged ? <p className={NOTICE_CLASS}>{nothingLogged}</p> : null}
          {missedControl}
          {plan.workouts.map((workout, index) => {
            const key = workoutKeyOf(workout, index);
            // Numbers, not an object, so the memoised card re-renders only when they change.
            // `saving`: a save that can change whether it is done; "Done ✓" waits for it (PERF-3 1b).
            const { done, total, saving } = shownProgress(workout, key, shown, inFlight);
            return (
              <WorkoutCard
                key={key}
                workout={workout}
                workoutKey={key}
                future={plan.future}
                headingId={`${headingId}-w${index}`}
                programName={programName(workout.programPublicId)}
                done={done}
                total={total}
                notSaved={notSavedIn(key)}
                saving={saving}
                busy={busyIn(key)}
                stored={storedIn(key)}
                firstDueDay={workout.moved?.firstDueDay ?? plan.day}
                moveControl={
                  !offersMove || (workout.workoutPublicId && offersMove(workout.workoutPublicId))
                    ? moveControl
                    : undefined
                }
                staysText={staysText}
                movedHere={
                  workout.moved
                    ? DAY_COPY.movedHere(
                        dayOnPage(workout.moved.firstDueDay, plan),
                        workout.moved.reason && MOVE_REASON_LABELS[workout.moved.reason],
                      )
                    : null
                }
              />
            );
          })}
          {/* Extras (L11), after the workouts as the prototype has them; nothing until wired. */}
          <ExtrasSection plan={plan} loadItems={loadItems} howTo={howTo} />
          <Announcer messages={said.held} />
        </section>
      </DayMoveContext>
    </DayContext>
  );
}

/** `was` with `key` in it or not, the same set when nothing changes (so no re-render). */
function toggled(was: ReadonlySet<string>, key: string, on: boolean): ReadonlySet<string> {
  if (was.has(key) === on) return was;
  const next = new Set(was);
  if (on) next.add(key);
  else next.delete(key);
  return next;
}
