'use client';

import {
  MAX_DAY_EXTRAS,
  ON_PROGRAM,
  SUPERVISION_LABELS,
  type DayExtra,
  type DayPlan,
} from '@mat-plan/shared';
import { useEffect, useId, useRef, useState } from 'react';

import type { MovementPickerProps } from '@/components/movements/movement-picker';
import { Button } from '@/components/ui/button';
import { PENDING_CLASS } from '@/components/ui/pending-class';
import { useAttempt } from '@/components/ui/use-attempt';
import { UndoLine } from '@/components/undo-line';
import { isNowhere } from '@/lib/a11y/focus-handoff';
import { FOCUS_TARGET_CLASS, NAME_WRAP_CLASS } from '@/lib/constants';
import type { MovementPickerData } from '@/lib/movements/movement-option';
import { cn } from '@/lib/utils';

import type { AddNext, AddStep, Added } from './add-extra-sheet';
import { athleteNameOf, DAY_COPY, EXTRA_COPY, type RefusalCopy } from './day-copy';
import { useDay } from './day-context';
import { extraText } from './extra-values';
import { CARD_CLASS, LOGGED_CARD_CLASS } from './row-parts';
import { EXTRAS_UNDO_ATTR, UNDO_AT, useExtras } from './use-extras';

/**
 * **Extras** (Beta 1 L11, K9; chunk 3a L1-4): under the day's workouts, the items logged on the day
 * outside any program, in the order they were logged, each with Remove while the day is open; Undo
 * after a Remove, as the list's last `<li>`; and "Add an extra" on today.
 *
 * **Each control waits on its member** (plan § "How a pending change stays out of the live app"):
 *
 * | Shown                | Only when                                                                         |
 * | -------------------- | --------------------------------------------------------------------------------- |
 * | "Add an extra"       | `addExtra` and `loadItems` are handed in, the day is today and writable,           |
 * |                      | and the athlete is on a program today (`onProgram` is `yes`; K9's `not_scheduled`) |
 * | The why-line         | `addExtra` and `loadItems` are handed in, and Add is not offered on a day that is  |
 * |                      | open or coming: yesterday, a future day, or today off a program (I-07); and once   |
 * |                      | midnight has passed since the day was opened                                       |
 * | Remove               | `removeExtra` is handed in and the day is writable                                |
 * | Undo                 | `restoreExtra` is handed in, after a Remove, while the day is writable and the    |
 * |                      | Remove is still undoable; otherwise its "removed" line stays, with no button. Off  |
 * |                      | the screen while another Remove saves                                              |
 *
 * The live page hands in all of it (`LiveDayScreen`, BETA1-G1 2w8). Headings: the day's section is an
 * `h2`, so Extras is an `h3`, as a workout is, and
 * each extra an `h4`, as an item is.
 *
 * **Yesterday's limit is said at each Remove** (Q8; panel U3-S1'): where `whyYesterday` is the line
 * shown, each Remove is described by it, so a screen reader hears that a removed extra cannot be
 * added back before removing one.
 */
export function ExtrasSection({
  plan,
  loadItems,
  howTo,
}: {
  plan: DayPlan;
  loadItems?: LoadItems;
  howTo?: MovementPickerProps['howTo'];
}) {
  const { actions, readOnly } = useDay();
  const base = useId();
  const section = useRef<HTMLElement>(null);
  const listed = plan.extras ?? [];
  const isToday = plan.day === plan.today;
  const addWired = Boolean(actions.addExtra && loadItems);
  const takesAdd = addWired && !readOnly && isToday && plan.onProgram === ON_PROGRAM.yes;
  const extras = useExtras(section, takesAdd);
  const canAdd = takesAdd && !extras.late;
  const name = athleteNameOf(plan);
  const why =
    !addWired || canAdd ? null : (!readOnly && extras.late) || whyLine(plan, readOnly, name);
  const removable = Boolean(actions.removeExtra) && !readOnly;
  const { gone } = extras;
  const undoShown = Boolean(gone && actions.restoreExtra && extras.removing === null);
  // A day that closed (`closeDay()`, or a read that came back not writable) takes Undo with it, as
  // it takes Remove: `restoreExtra` would only answer `closed_day` (the Move line's `backDay` rule).
  const undoable = Boolean(gone && !gone.dead && !readOnly);
  if (!listed.length && !undoShown && !canAdd && !why) return null;

  const headingId = `${base}-heading`;
  const whyId = `${base}-why`;
  const describedByWhy =
    why !== null && (why === EXTRA_COPY.whyYesterday || why === extras.late) ? whyId : undefined;
  const intro = canAdd
    ? EXTRA_COPY.intro
    : !listed.length && !undoShown
      ? null
      : removable
        ? EXTRA_COPY.introOpen
        : EXTRA_COPY.introPast;
  const failureAt = (at: string): RefusalCopy | null =>
    extras.failure?.at === at ? extras.failure.copy : null;

  return (
    <section ref={section} aria-labelledby={headingId} className="flex flex-col gap-3">
      {/* Takes focus when Undo is withdrawn under it (the focus table), so it is focusable but not
          tabbable (panel U2-N2). */}
      <h3 id={headingId} tabIndex={-1} className={cn('text-lg font-semibold', FOCUS_TARGET_CLASS)}>
        {EXTRA_COPY.heading}
      </h3>
      {intro ? <p className="text-muted-foreground text-sm">{intro}</p> : null}
      {why ? (
        <p id={whyId} className={cn('text-muted-foreground text-sm', NAME_WRAP_CLASS)}>
          {why}
        </p>
      ) : null}
      {listed.length || undoShown ? (
        // `role="list"`: Safari drops a list's semantics when its style removes the markers.
        <ul role="list" className="flex flex-col gap-3">
          {listed.map((extra) => (
            <ExtraCard
              key={extra.entryPublicId}
              extra={extra}
              errorId={`${base}-${extra.entryPublicId}-error`}
              removable={removable}
              removing={extras.removing === extra.entryPublicId}
              held={extras.removing !== null || extras.undoing}
              describedBy={describedByWhy}
              failure={failureAt(extra.entryPublicId)}
              onRemove={() => void extras.remove(extra)}
              onReload={extras.reload}
            />
          ))}
          {undoShown && gone ? (
            <li {...{ [EXTRAS_UNDO_ATTR]: '' }} className="flex flex-col gap-2">
              {/* R8: the shared line, unchanged, inside the list's own last item (the prototype's
                  place for it); its message is visible text and the day's `Announcer` speaks. */}
              <UndoLine
                message={EXTRA_COPY.removed(gone.extra.name)}
                undoLabel={EXTRA_COPY.undoLabel(gone.extra.name)}
                messageId={`${base}-removed`}
                pending={extras.undoing}
                onUndo={undoable ? () => void extras.undo() : undefined}
              />
              <FailureLine
                copy={failureAt(UNDO_AT)}
                id={`${base}-undo-error`}
                onReload={extras.reload}
              />
            </li>
          ) : null}
        </ul>
      ) : null}
      {canAdd && loadItems ? (
        <AddExtra
          athlete={name}
          today={plan.today}
          full={listed.length >= MAX_DAY_EXTRAS}
          loadItems={loadItems}
          howTo={howTo}
          onAdded={({ name: item, result, trackingType, away }) =>
            extras.added(item, result, trackingType, away)
          }
          onClosedDay={extras.addClosed}
        />
      ) : null}
    </section>
  );
}

/**
 * Reads the items to pick from, or `null` when only a fresh page can (signed out, no household).
 * `signal` ends it once the wait is over.
 */
export type LoadItems = (signal: AbortSignal) => Promise<MovementPickerData | null>;

/**
 * The add sheets' module (`add-extra-sheet.tsx`), fetched apart from the day page's own code: it
 * carries the shared picker, which the page otherwise never loads (PERF-1's per-route budget).
 */
const loadSheets = () => import('./add-extra-sheet');

/** How long a tap on Add waits for the items and the sheets before it says they did not load. */
export const ITEMS_WAIT_MS = 10_000;

/** What the sheets need: their code, and the items to pick from. */
type Ready = {
  Sheets: Awaited<ReturnType<typeof loadSheets>>['AddExtraSheets'];
  picker: MovementPickerData;
};

/** Both reads together, within `ITEMS_WAIT_MS`; a failure of either, or the time running out, rejects. */
async function loadAdd(loadItems: LoadItems): Promise<Ready | null> {
  const wait = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      wait.abort();
      reject(new Error('items: no answer in time'));
    }, ITEMS_WAIT_MS);
  });
  try {
    const both = Promise.all([loadItems(wait.signal), loadSheets()]);
    const [picker, sheets] = await Promise.race([both, late]);
    return picker && { Sheets: sheets.AddExtraSheets, picker };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Watches for the person moving on from `opener`: a tap anywhere else, or focus going anywhere
 * else. Both, because iOS Safari does not focus a tapped button. Returns the answer, and stops.
 */
function watchForMoveOn(opener: HTMLElement | null): () => boolean {
  let moved = false;
  const onTap = (event: Event) => {
    if (!(event.target instanceof Node && opener?.contains(event.target))) moved = true;
  };
  const onFocus = (event: Event) => {
    if (!isNowhere(event.target instanceof Element ? event.target : null, opener)) moved = true;
  };
  document.addEventListener('pointerdown', onTap, true);
  document.addEventListener('focusin', onFocus, true);
  return () => {
    document.removeEventListener('pointerdown', onTap, true);
    document.removeEventListener('focusin', onFocus, true);
    return moved;
  };
}

/**
 * **"Add an extra"'s opener**, rendered with the page, and its two sheets (`AddExtraSheets`).
 *
 * - **The first tap loads the items** (`loadItems`) with the sheets' code, whose own fetch starts
 *   as soon as Add is on screen. The button keeps focus and says "Loading items…"; the picker opens
 *   by itself only if the person has not moved on (`watchForMoveOn`), else the announcer says the
 *   items are ready. A failure of either is one line under the button, never the page's error
 *   screen, and the next tap tries both again. Loaded once, kept for the visit; read again after an
 *   Add was refused for an item that is gone.
 * - **The tap checks midnight first**, and again once the items load, before anyone picks and types
 *   for a day that has ended.
 * - **On a full day (`MAX_DAY_EXTRAS` listed) the button stays**, with the line that says so under it:
 *   hiding it would close an open sheet when another phone adds the last one. A tap says the line and
 *   reads the day again, so a page another phone has made stale corrects itself.
 * - **An Add still sending when its sheet is closed** is answered here: the button names the item
 *   until the answer, and a failure shows under it.
 */
function AddExtra({
  athlete,
  today,
  full,
  loadItems,
  howTo,
  onAdded,
  onClosedDay,
}: {
  athlete: string;
  today: string;
  /** The day lists `MAX_DAY_EXTRAS`. */
  full: boolean;
  loadItems: LoadItems;
  howTo?: MovementPickerProps['howTo'];
  onAdded: (added: Added) => void;
  /** The day no longer takes extras; `item`, when an Add met that. */
  onClosedDay: (item: string | null) => void;
}) {
  const { announce, pinDay, reload } = useDay();
  const problemId = useId();
  const fullId = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState<AddStep>('closed');
  const next = useRef<AddNext>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const stale = useRef(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [problem, setProblem] = useState<RefusalCopy | null>(null);
  // Leaving the screen ends the wait, so a list that lands later opens nothing.
  const { begin, isCurrent } = useAttempt();
  useEffect(() => {
    // A failed preload is not an error here: the tap's own load tries again.
    loadSheets().catch(() => undefined);
  }, []);

  const inert = loading || sending !== null;
  // Read when the items land, not when the tap was made: another phone may have added since.
  const fullNow = useRef(full);
  useEffect(() => {
    fullNow.current = full;
  }, [full]);

  function show() {
    next.current = null;
    setStep('picking');
  }

  /** The day is full: the line under the button is said, and the day is read again. */
  function sayFull() {
    announce(EXTRA_COPY.full);
    reload();
  }

  function fail(copy: RefusalCopy) {
    setProblem(copy);
    announce(copy.message);
  }

  async function open() {
    if (inert) return;
    if (pinDay()) return onClosedDay(null);
    setProblem(null);
    if (full) return sayFull();
    if (ready && !stale.current) return show();
    const n = begin();
    const movedOn = watchForMoveOn(opener.current);
    setLoading(true);
    announce(EXTRA_COPY.loading);
    // `undefined` is a failure, said below; `null` is the route's 404.
    const loaded = await loadAdd(loadItems).catch(() => {
      // Offline, too slow or a stale build: one line for all three, and the next tap tries again.
      return undefined;
    });
    const moved = movedOn();
    if (!isCurrent(n)) return;
    setLoading(false);
    if (pinDay()) return onClosedDay(null);
    if (loaded === undefined) return fail({ message: EXTRA_COPY.loadFailed, reload: false });
    if (loaded === null) return fail({ message: EXTRA_COPY.loadGone, reload: true });
    stale.current = false;
    setReady(loaded);
    if (fullNow.current) return sayFull();
    if (moved) announce(EXTRA_COPY.ready);
    else show();
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        ref={opener}
        type="button"
        variant="outline"
        size="lg"
        className={cn(
          'h-auto min-h-11 w-full text-base whitespace-normal',
          NAME_WRAP_CLASS,
          PENDING_CLASS,
        )}
        aria-haspopup="dialog"
        aria-describedby={
          [full ? fullId : undefined, problem ? problemId : undefined].filter(Boolean).join(' ') ||
          undefined
        }
        // `aria-disabled`, never `disabled`: focus stays on it while it waits.
        aria-disabled={inert || undefined}
        onClick={() => void open()}
      >
        {loading
          ? EXTRA_COPY.loading
          : sending !== null
            ? EXTRA_COPY.sendingItem(sending)
            : EXTRA_COPY.add}
      </Button>
      {full ? (
        <p id={fullId} className="text-muted-foreground text-sm">
          {EXTRA_COPY.full}
        </p>
      ) : null}
      <FailureLine copy={problem} id={problemId} onReload={reload} />
      {ready ? (
        <ready.Sheets
          athlete={athlete}
          today={today}
          picker={ready.picker}
          howTo={howTo}
          onAdded={onAdded}
          onClosedDay={onClosedDay}
          onSending={setSending}
          onFailedAway={fail}
          onStaleItems={() => {
            stale.current = true;
          }}
          step={step}
          setStep={setStep}
          nextRef={next}
          openerRef={opener}
        />
      ) : null}
    </div>
  );
}

/** Why "Add an extra" is not offered (the prototype's I-07), or `null` on a locked day. */
function whyLine(plan: DayPlan, readOnly: boolean, name: string): string | null {
  if (plan.future) return EXTRA_COPY.whyFuture;
  // A closed day, or an archived athlete's: the page already says why nothing can be added.
  if (readOnly) return null;
  if (plan.day !== plan.today) return EXTRA_COPY.whyYesterday;
  return EXTRA_COPY.whyNoProgram(name);
}

/** One extra: its tag, name, what was done and the logged tick; Remove while the day is open. */
function ExtraCard({
  extra,
  errorId,
  removable,
  removing,
  held,
  describedBy,
  failure,
  onRemove,
  onReload,
}: {
  extra: DayExtra;
  errorId: string;
  removable: boolean;
  removing: boolean;
  /** Any extras write is saving, this card's or another's: Remove waits for it. */
  held: boolean;
  describedBy?: string;
  failure: RefusalCopy | null;
  onRemove: () => void;
  onReload: () => void;
}) {
  const described = [describedBy, failure ? errorId : undefined].filter(Boolean).join(' ');
  return (
    <li
      data-extra={extra.entryPublicId}
      tabIndex={-1}
      className={cn(CARD_CLASS, LOGGED_CARD_CLASS, 'flex flex-col gap-2', FOCUS_TARGET_CLASS)}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 grow">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            {EXTRA_COPY.tag}
          </p>
          <h4 className={cn('font-semibold', NAME_WRAP_CLASS)}>{extra.name}</h4>
          {extra.supervision ? (
            <p className="text-card-foreground mt-1 text-sm font-medium">
              {SUPERVISION_LABELS[extra.supervision]}
            </p>
          ) : null}
          <p className="text-sm">{extraText(extra)}</p>
        </div>
        <span className="flex shrink-0 items-center justify-center text-lg">
          <span aria-hidden="true">✓</span>
          <span className="sr-only">{DAY_COPY.logged}</span>
        </span>
      </div>
      {removable ? (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className={cn('self-start', PENDING_CLASS)}
          aria-label={EXTRA_COPY.removeLabel(extra.name)}
          aria-describedby={described || undefined}
          // `aria-disabled`, never `disabled`: focus stays on it for the round trip.
          aria-disabled={held || undefined}
          onClick={() => {
            if (!held) onRemove();
          }}
        >
          {removing ? EXTRA_COPY.removing : EXTRA_COPY.remove}
        </Button>
      ) : null}
      <FailureLine copy={failure} id={errorId} onReload={onReload} />
    </li>
  );
}

/** A refused extras write, in place, with Reload when the page is out of date. */
function FailureLine({
  copy,
  id,
  onReload,
}: {
  copy: RefusalCopy | null;
  id: string;
  onReload: () => void;
}) {
  if (!copy) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p id={id} className={cn('text-destructive text-sm', NAME_WRAP_CLASS)}>
        {copy.message}
      </p>
      {copy.reload ? (
        <Button type="button" variant="outline" size="sm" onClick={onReload}>
          {DAY_COPY.reload}
        </Button>
      ) : null}
    </div>
  );
}
