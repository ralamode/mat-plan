'use client';

import { supersetLabels, type DayItem, type DayWorkout } from '@mat-plan/shared';
import { memo, useState } from 'react';

import { FOCUS_TARGET_CLASS, itemCountText, NAME_WRAP_CLASS } from '@/lib/constants';
import { cn } from '@/lib/utils';

import { CollapseButton, CollapsedLine } from './collapsed-line';
import { DAY_COPY } from './day-copy';
import { ItemCard } from './item-card';
import { useDay } from './day-context';
import { useCollapse } from './use-collapse';
import { itemKeyOf } from './use-row';

/**
 * One workout of the day (FAM-1 step 13; v12's "Morning habits" card).
 *
 * The slot line names the label and, when the athlete is on more than one program that day, the
 * program (plain text: the program page is lane B's and not wired yet). The progress reads
 * "2 of 10", "Done ✓" when every row is logged, and **nothing when the workout has no rows to
 * count** (plan §4 "As built": `total` 0 never reads as done). The count is the rows' as they
 * show it, so it moves at the tap (`shownProgress`, PERF-3 1b); "Done ✓" and "Collapse" wait while
 * a save that can change whether it is done is in flight (`saving`), and arrive when it settles. "1 not saved"
 * stays beside it while a row's save has failed, so a failure that scrolled out of sight is still
 * seen. On a look-ahead day, where nothing can be logged, the line says the workout's size instead
 * ("6 items", as v12).
 *
 * **Supersets** (13b): neighbouring items of one group sit together under "Superset A", with each
 * item's ordinal label (A1, A2: `supersetLabels`, the contract's rule) and the group's rest after
 * them.
 *
 * **A workout finished when the person arrives folds to one line** (12c-iii, D38; `useCollapse`):
 * "Morning habits · Morning · 10 of 10", a tap opens it, and an open finished workout offers
 * "Collapse" while nothing in it is busy (a write in flight, a Change typed, an added set). Finished
 * means every row logged, none failed, on a day that can be logged. The body is **hidden, never
 * unmounted**: each row holds this visit's typed text and un-tick token. The region keeps the
 * workout's bare name in both states (its label is the name's own span).
 */
export const WorkoutCard = memo(function WorkoutCard({
  workout,
  workoutKey,
  headingId,
  programName,
  done,
  total,
  notSaved,
  future,
  saving = false,
  busy = false,
}: {
  workout: DayWorkout;
  workoutKey: string;
  headingId: string;
  programName: string | null;
  /** The count as its rows show it (`shownProgress`, PERF-3 1b): it moves at the tap. */
  done: number;
  total: number;
  notSaved: number;
  future: boolean;
  /**
   * A ✓ or un-tick in flight that can change whether it is done (a prescribed set): the heading
   * reads the count ("10 of 10"), and "Done ✓" and "Collapse" wait for it (PERF-3 1b, decided 1;
   * maintainer, 2026-11-30: an extra set's save never holds it). Computed by `shownProgress`.
   */
  saving?: boolean;
  /** A row of it has work not saved yet: "Collapse" is not offered (12c-iii §4). */
  busy?: boolean;
}) {
  const { readOnly } = useDay();
  const finished = !readOnly && total > 0 && done >= total && notSaved === 0 && !saving;
  // "Collapse" keeps its slot on any workout that can be logged and has rows, held (in place but
  // unusable) until finished and while busy: so it never comes or goes under a thumb (12c-iii review).
  const slot = !readOnly && !future && total > 0;
  const held = busy || !finished;
  const { folded, bodyId, lineRef, collapseRef, nameRef, open, collapse } = useCollapse(
    finished,
    held,
  );
  const progress = future
    ? itemCountText(workout.items.length)
    : total === 0
      ? null
      : done >= total && !saving
        ? DAY_COPY.doneMark
        : DAY_COPY.progress(done, total);
  const items = useItemsShownThisVisit(workout);
  const labels = supersetLabels(items);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 border-t pt-4">
      {/* The slot line, only when open: folded, the line carries the label or the program. */}
      {!folded && (workout.label || programName) ? (
        <p className="text-muted-foreground flex flex-wrap justify-between gap-x-3 text-xs font-medium tracking-wide">
          <span className={cn('uppercase', NAME_WRAP_CLASS)}>{workout.label}</span>
          {programName ? <span className={NAME_WRAP_CLASS}>{programName}</span> : null}
        </p>
      ) : null}
      {folded ? (
        <h3 className="text-lg font-semibold">
          <CollapsedLine
            name={workout.name}
            nameId={headingId}
            detail={workout.label ?? programName}
            count={DAY_COPY.progress(done, total)}
            bodyId={bodyId}
            lineRef={lineRef}
            onOpen={open}
          />
        </h3>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className={cn('text-lg font-semibold', NAME_WRAP_CLASS)}>
            {/* The focus target when the line or "Collapse" goes by itself (`useCollapse`). */}
            <span id={headingId} ref={nameRef} tabIndex={-1} className={FOCUS_TARGET_CLASS}>
              {workout.name}
            </span>
          </h3>
          {/* 44px tall on any day that can be logged, so "Collapse" coming never moves the rows. */}
          <div className={cn('flex items-center gap-x-1', slot && 'min-h-11')}>
            {progress || notSaved > 0 ? (
              // A reserved width: the count is wider than "Done ✓" and shows between the tap and
              // the settle, so a heading that wrapped only for it would move the rows under a
              // thumb, and back (PERF-3 1b; invariant 24). `10ch` holds the widest count a workout
              // can reach, "600 of 600" (`MAX_WORKOUT_ITEMS` × `MAX_SETS_PER_MOVEMENT`): six
              // tabular digits at 1ch each, and two spaces and "of" narrower than the 4ch left.
              <p className="text-muted-foreground min-w-[10ch] text-right text-sm tabular-nums">
                {progress}
                {notSaved > 0 ? (
                  <>
                    {progress ? <span aria-hidden="true"> · </span> : null}
                    <span className="text-destructive">{DAY_COPY.notSaved(notSaved)}</span>
                  </>
                ) : null}
              </p>
            ) : null}
            {slot ? (
              <CollapseButton
                name={workout.name}
                bodyId={bodyId}
                collapseRef={collapseRef}
                onCollapse={collapse}
                held={held}
              />
            ) : null}
          </div>
        </div>
      )}
      {/* Hidden, never unmounted: the rows keep this visit's typed text and un-tick tokens. */}
      <div id={bodyId} hidden={folded} className="flex flex-col gap-3">
        {workout.description ? (
          <p className={cn('text-muted-foreground text-sm', NAME_WRAP_CLASS)}>
            {workout.description}
          </p>
        ) : null}
        <ul className="flex flex-col gap-3">
          {groupsOf(items).map((group) => {
            const cards = group.map(({ item, index }) => (
              <ItemCard
                key={itemKeyOf(item)}
                workout={workout}
                workoutKey={workoutKey}
                item={item}
                label={labels[index] ?? null}
              />
            ));
            const superset = group[0]!.item.superset;
            // A group of one (only one of its items shown, on a closed day) keeps its container and
            // its rest line, as v12 does, so its label is never unexplained.
            if (!superset) return cards;
            const letter = supersetLetterOf(labels[group[0]!.index] ?? '');
            const rest = workout.restAfter[superset.group];
            return (
              // Keyed by its first item: a group whose items are not neighbours shows as two runs, and
              // an item added above it must not remount it (typed text and un-tick tokens live inside).
              <li
                key={`superset:${itemKeyOf(group[0]!.item)}`}
                className="border-primary border-l-2 pl-3"
              >
                <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
                  {DAY_COPY.superset(letter)}
                </p>
                <ul aria-label={DAY_COPY.superset(letter)} className="flex flex-col gap-3">
                  {cards}
                </ul>
                {rest ? (
                  <p className={cn('text-muted-foreground mt-2 text-sm', NAME_WRAP_CLASS)}>
                    {DAY_COPY.rest(rest)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
});

/** The items in runs: neighbouring items of one superset group together, every other item alone. */
function groupsOf(items: readonly DayItem[]): Array<Array<{ item: DayItem; index: number }>> {
  const out: Array<Array<{ item: DayItem; index: number }>> = [];
  items.forEach((item, index) => {
    const last = out.at(-1);
    const group = item.superset?.group;
    if (group && last && last[0]!.item.superset?.group === group) last.push({ item, index });
    else out.push([{ item, index }]);
  });
  return out;
}

/** A superset label's letter: `A` of `A1`, `AB` of `AB2` (the contract's labels, `supersetLabels`). */
export function supersetLetterOf(label: string): string {
  return label.replace(/\d+$/, '');
}

/**
 * The workout's items, plus any **removed item** shown earlier this visit that the page's data has
 * since dropped (D20, D7). A removed item is listed only through its logged rows, so un-ticking all
 * of them drops it from the data; kept here, its rows stay, un-ticked, and can be ticked back. Only
 * on a day that can be written: a read-only day shows the page's data as it is.
 */
function useItemsShownThisVisit(workout: DayWorkout): DayItem[] {
  const { readOnly } = useDay();
  const removedNow = workout.items.filter((i) => i.prescriptionPublicId === null);
  const [removed, setRemoved] = useState<ReadonlyMap<string, DayItem>>(
    () => new Map(removedNow.map((i) => [itemKeyOf(i), i])),
  );
  if (removedNow.some((i) => removed.get(itemKeyOf(i)) !== i)) {
    setRemoved(new Map([...removed, ...removedNow.map((i) => [itemKeyOf(i), i] as const)]));
  }
  if (readOnly || !workout.scheduled) return workout.items;
  const listed = new Set(workout.items.map(itemKeyOf));
  // A dropped item is no longer logged: its rows say so, so it neither looks done nor shows a
  // pressed ✓. Rows this visit un-ticked keep their numbers and re-tick through the row's own state.
  const dropped = [...removed.values()]
    .filter((i) => !listed.has(itemKeyOf(i)))
    .map((i) => ({ ...i, rows: i.rows.map((r) => ({ ...r, logged: null })) }));
  return [...workout.items, ...dropped];
}
