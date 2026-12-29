'use client';

import { ON_PROGRAM, SUPERVISION_LABELS, type DayExtra, type DayPlan } from '@mat-plan/shared';
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';

import type { MovementPickerProps } from '@/components/movements/movement-picker';
import { Button } from '@/components/ui/button';
import { PENDING_CLASS } from '@/components/ui/pending-class';
import { UndoLine } from '@/components/undo-line';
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
 * | "Add an extra"       | `addExtra` and the picker's data are handed in, the day is today and writable,     |
 * |                      | and the athlete is on a program today (`onProgram` is `yes`; K9's `not_scheduled`) |
 * | The why-line         | `addExtra` and the picker are handed in, and Add is not offered on a day that is   |
 * |                      | open or coming: yesterday, a future day, or today off a program (I-07)             |
 * | Remove               | `removeExtra` is handed in and the day is writable                                |
 * | Undo                 | `restoreExtra` is handed in, after a Remove, while the day is writable and the    |
 * |                      | Remove is still undoable; otherwise its "removed" line stays, with no button      |
 *
 * So the live page, which hands in none of the three until 2w8's second PR, renders nothing here
 * for a day with no extras. Headings: the day's section is an `h2`, so Extras is an `h3`, as a workout is, and
 * each extra an `h4`, as an item is.
 *
 * **Yesterday's limit is said at each Remove** (Q8; panel U3-S1'): where `whyYesterday` is the line
 * shown, each Remove is described by it, so a screen reader hears that a removed extra cannot be
 * added back before removing one.
 */
export function ExtrasSection({
  plan,
  picker,
  howTo,
}: {
  plan: DayPlan;
  picker?: MovementPickerData;
  howTo?: MovementPickerProps['howTo'];
}) {
  const { actions, readOnly } = useDay();
  const base = useId();
  const section = useRef<HTMLElement>(null);
  const extras = useExtras(section);

  const listed = plan.extras ?? [];
  const isToday = plan.day === plan.today;
  const addWired = Boolean(actions.addExtra && picker);
  const canAdd = addWired && !readOnly && isToday && plan.onProgram === ON_PROGRAM.yes;
  const name = athleteNameOf(plan);
  const why = !addWired || canAdd ? null : whyLine(plan, readOnly, name);
  const removable = Boolean(actions.removeExtra) && !readOnly;
  const { gone } = extras;
  const undoShown = Boolean(gone && actions.restoreExtra);
  // A day that closed (`closeDay()`, or a read that came back not writable) takes Undo with it, as
  // it takes Remove: `restoreExtra` would only answer `closed_day` (the Move line's `backDay` rule).
  const undoable = Boolean(gone && !gone.dead && !readOnly);
  if (!listed.length && !undoShown && !canAdd && !why) return null;

  const headingId = `${base}-heading`;
  const whyId = `${base}-why`;
  const describedByWhy = why === EXTRA_COPY.whyYesterday ? whyId : undefined;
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
      {canAdd && picker ? (
        <AddExtra
          athlete={name}
          today={plan.today}
          picker={picker}
          howTo={howTo}
          onAdded={({ name: item, result, trackingType }) =>
            extras.added(item, result, trackingType)
          }
        />
      ) : null}
    </section>
  );
}

/**
 * The add sheets' module (`add-extra-sheet.tsx`), fetched apart from the day page's own code: it
 * carries the shared picker, which the page otherwise never loads (PERF-1's per-route budget).
 * One loader, so the preload and `lazy` share one request.
 */
const loadSheets = () => import('./add-extra-sheet');
const AddExtraSheets = lazy(() => loadSheets().then((m) => ({ default: m.AddExtraSheets })));

/**
 * **"Add an extra"'s opener**, rendered with the page, and its two sheets, mounted at the first tap
 * (`AddExtraSheets`). The sheets' code is fetched as soon as Add is on screen, so a tap rarely waits
 * on the network; until it lands the tap shows nothing more, and the sheet opens when it does.
 */
function AddExtra({
  athlete,
  today,
  picker,
  howTo,
  onAdded,
}: {
  athlete: string;
  today: string;
  picker: MovementPickerData;
  howTo?: MovementPickerProps['howTo'];
  onAdded: (added: Added) => void;
}) {
  const opener = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState<AddStep>('closed');
  const next = useRef<AddNext>(null);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    // A failed preload is not an error here: the tap's own `lazy` load tries again.
    loadSheets().catch(() => undefined);
  }, []);
  return (
    <div>
      <Button
        ref={opener}
        type="button"
        variant="outline"
        size="lg"
        className="w-full text-base"
        aria-haspopup="dialog"
        onClick={() => {
          next.current = null;
          setOpened(true);
          setStep('picking');
        }}
      >
        {EXTRA_COPY.add}
      </Button>
      {opened ? (
        <Suspense fallback={null}>
          <AddExtraSheets
            athlete={athlete}
            today={today}
            picker={picker}
            howTo={howTo}
            onAdded={onAdded}
            step={step}
            setStep={setStep}
            nextRef={next}
            openerRef={opener}
          />
        </Suspense>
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
  describedBy,
  failure,
  onRemove,
  onReload,
}: {
  extra: DayExtra;
  errorId: string;
  removable: boolean;
  removing: boolean;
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
          aria-disabled={removing || undefined}
          onClick={() => {
            if (!removing) onRemove();
          }}
        >
          {EXTRA_COPY.remove}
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
      <p id={id} className="text-destructive text-sm">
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
