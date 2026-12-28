'use client';

import { supersetLabels, type DayItem, type DayWorkout } from '@mat-plan/shared';
import { memo, useState, type ReactNode } from 'react';

import {
  FOCUS_TARGET_CLASS,
  itemCountText,
  NAME_WRAP_CLASS,
  WORKOUT_BAND_CLASS,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

import { CollapseButton, CollapsedLine } from './collapsed-line';
import { DAY_COPY } from './day-copy';
import { ItemCard } from './item-card';
import { ON_BAND_SURFACE_CLASS } from './row-parts';
import { useDay } from './day-context';
import { boxesAfter, NO_BOXES, runsOf, type ShownItem, type SupersetBoxes } from './superset-boxes';
import { useCollapse } from './use-collapse';
import { cardKeyOf } from './use-row';
import { WorkoutOccurrenceContext } from './workout-occurrence';

/**
 * One workout of the day (FAM-1 step 13; v12's "Morning habits" card).
 *
 * **A band, and a heading that carries its time** (tech debt, `docs/plans/td-day-section-bands.md`;
 * day-page.md invariant 27): each workout is a full-bleed band (`WORKOUT_BAND_CLASS`), so workouts do
 * not run together on a fast scroll. The heading's top line names the slot's label (uppercase, full
 * contrast, above "Superset A") and, when the athlete is on more than one program that day, the
 * program (plain text); the name is below it. The heading is named "label, program, name"
 * (`headingLabel`), the region the bare name. Below 640px the count and Collapse sit on their own
 * line under the heading.
 *
 * The progress reads
 * "2 of 10", "Done ✓" when every row is logged, and **nothing when the workout has no rows to
 * count** (plan §4 "As built": `total` 0 never reads as done). The count is the rows' as they
 * show it, so it moves at the tap (`shownProgress`, PERF-3 1b); "Done ✓" and "Collapse" wait while
 * a save that can change whether it is done is in flight (`saving`), and arrive when it settles. "1 not saved"
 * (on a chip of the page's colour) stays beside it, or under it in a `compact:` band, while a row's
 * save has failed, so a failure that scrolled out of sight is still seen. On a look-ahead
 * day, where nothing can be logged, the line says the workout's size instead ("6 items", as v12).
 *
 * **Supersets** (13b): neighbouring items of one group sit together under "Superset A", with each
 * item's ordinal label (A1, A2: `supersetLabels`, the contract's rule) and the group's rest after
 * them. The box around them is the visit's, not the superset's (`superset-boxes.ts`): a pair another
 * phone takes apart leaves its cards in the box, drawn plain, so a typed number and its focus stay.
 *
 * **A workout finished when the person arrives folds to one line** (12c-iii, D38; `useCollapse`):
 * "Morning habits · Morning · 10 of 10", a tap opens it, and an open finished workout offers
 * "Collapse" while nothing in it is busy (a write in flight, a Change typed, an added set). Finished
 * means every row logged, none failed, on a day that can be logged. The body is **hidden, never
 * unmounted**: each row holds this visit's typed text and un-tick token. The region keeps the
 * workout's bare name in both states (its label is the name's own span).
 *
 * **A moved workout** (Beta 1 P4; chunk 3a L1-3): one moved onto this day reads "Moved here from
 * Wed, Dec 2" under its name (its own day, never a chained move's middle day, whose page lists
 * nothing about it; the program page says the same), a `<p>` outside the `<h3>` (whose `aria-label` would silence it) that
 * describes the region. **The Move day line** (crossing 1): when the page hands a `moveControl`
 * and the workout has a live id, the card renders it on its own line above the items, inside
 * `WorkoutOccurrenceContext`. Once the workout is started (a row logged or un-ticked, a ✓ in
 * flight) the line says why it stays (`DAY_COPY.stays`) instead, **in the same 44px box**, and it
 * stays started for the visit even if the ✓ is un-ticked again (a hidden entry still counts as
 * started, RG38). Typing alone is not starting: a typed number never swaps the line (UX panel,
 * invariant 24).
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
  stored = false,
  firstDueDay,
  moveControl,
  staysText,
  movedHere,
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
  /** A row of it holds a stored entry this visit (`setRowStored`): the workout is started. */
  stored?: boolean;
  /** K14's day for this occurrence: `moved.firstDueDay`, else the page's day. */
  firstDueDay: string;
  /** The page's Move day control (crossing 1); `undefined` until the integration PR hands one. */
  moveControl?: ReactNode;
  /** What the Move day line says once the workout is started (`DAY_COPY.stays`). */
  staysText: string;
  /**
   * "Moved here from …" for a moved-in workout, else `null`: said by the page, which knows whether
   * its days carry a year (`dayOnPage`).
   */
  movedHere: string | null;
}) {
  const { readOnly } = useDay();
  const finished = !readOnly && total > 0 && done >= total && notSaved === 0 && !saving;
  // "Collapse" keeps its slot on any workout that can be logged and has rows, held (in place but
  // unusable) until finished and while busy: so it never comes or goes under a thumb (12c-iii review).
  const slot = !readOnly && !future && total > 0;
  // ⚠️ `finished` needs `notSaved === 0`, and a row showing a message is `busy`, so "N not saved"
  // always holds Collapse: in a `compact:` band the chip sits in the slot a held Collapse leaves
  // empty (`chipInSlot`), never over a usable one.
  const held = busy || !finished;
  const chipInSlot = slot && held;
  const { folded, bodyId, lineRef, collapseRef, nameRef, cardRef, open, collapse } = useCollapse(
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
  const { items, boxes } = useItemsShownThisVisit(workout);
  const labels = supersetLabels(items.map(({ item }) => item));
  const started = useStarted(workout, stored, saving);
  const movedHereId = `${headingId}-moved`;
  const moveLine =
    moveControl !== undefined && workout.workoutPublicId !== null ? (
      <div className="flex min-h-11 items-center">
        {started ? (
          <p className="text-muted-foreground text-sm">{staysText}</p>
        ) : (
          <WorkoutOccurrenceContext
            value={{ workoutPublicId: workout.workoutPublicId, firstDueDay, name: workout.name }}
          >
            {moveControl}
          </WorkoutOccurrenceContext>
        )}
      </div>
    ) : null;
  return (
    <section
      aria-labelledby={headingId}
      aria-describedby={movedHere && !folded ? movedHereId : undefined}
      // A container: the header's count and Collapse stack by the band's width (`compact:`, L1-6).
      className={cn(WORKOUT_BAND_CLASS, '@container flex flex-col gap-3')}
    >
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
        // Below 640px a column: the count and Collapse always sit on their own line under the
        // heading, so every workout places them alike and "N not saved" arriving never wraps the
        // row (Q4). From 640px a row, the count on the name's line (its last baseline).
        <div
          data-workout-header
          className="flex flex-col sm:flex-row sm:flex-wrap sm:items-baseline-last sm:justify-between sm:gap-x-3"
        >
          {/* The name and, for a moved-in workout, where it came from: one column, so the line
              follows the name before the count (UX panel, L1-3). */}
          <div className={cn('flex flex-col items-start', NAME_WRAP_CLASS)}>
            <h3
              // Named from the parts it shows, in order, as `CollapsedLine` is: from its content,
              // Chromium reads the uppercase transform and pads the block spans ("BEFORE PRACTICE ,
              // Morning habits"). The region is still named by the name span alone.
              aria-label={headingLabel(workout, programName)}
              className={cn('flex flex-col items-start font-semibold', NAME_WRAP_CLASS)}
            >
              {workout.label || programName ? (
                <span className="text-sm">
                  {workout.label ? (
                    <span className="text-foreground tracking-wide uppercase">{workout.label}</span>
                  ) : null}
                  {workout.label && programName ? (
                    <span aria-hidden="true" className="text-muted-foreground font-normal">
                      {' · '}
                    </span>
                  ) : null}
                  {programName ? (
                    <span className="text-muted-foreground font-normal">{programName}</span>
                  ) : null}
                </span>
              ) : null}
              {/* The focus target when the line, "Collapse" or an item's card goes by itself
                  (`useCollapse`). */}
              <span
                id={headingId}
                ref={nameRef}
                tabIndex={-1}
                className={cn('text-xl', FOCUS_TARGET_CLASS)}
              >
                {workout.name}
              </span>
            </h3>
            {movedHere ? (
              <p id={movedHereId} className="text-muted-foreground text-sm">
                {movedHere}
              </p>
            ) : null}
          </div>
          {/* 44px tall on any day that can be logged, so "Collapse" coming never moves the rows. */}
          {/* At the right on its own line, the edge it sits on from 640px; `sm:ml-auto` keeps it
              there if a very long name still wraps the row. In a `compact:` band (large text on a
              phone, L1-6) Collapse always sits under the count, right-aligned: on one line, "N not
              saved" arriving would wrap Collapse and move the rows under a thumb (invariant 24).
              And "N not saved" leaves the count's line there for the top of Collapse's slot, which
              is empty while it shows (Collapse is held): beside a two-digit count at 320px with
              200% text the line wrapped and moved the rows. One line (`whitespace-nowrap`), and
              under the count rather than centred in the slot, so it reads as the count's status,
              not as a button. */}
          <div
            className={cn(
              'flex items-center gap-x-1 self-end sm:ml-auto sm:self-auto',
              'compact:flex-col compact:items-end',
              slot && 'min-h-11',
            )}
          >
            {progress || notSaved > 0 ? (
              // A reserved width: the count is wider than "Done ✓" and shows between the tap and
              // the settle, so a heading that wrapped only for it would move the rows under a
              // thumb, and back (PERF-3 1b; invariant 24). `10ch` holds the widest count a workout
              // can reach, "600 of 600" (`MAX_WORKOUT_ITEMS` × `MAX_SETS_PER_MOVEMENT`): six
              // tabular digits at 1ch each, and two spaces and "of" narrower than the 4ch left.
              <p
                className={cn(
                  'text-muted-foreground min-w-[10ch] text-right text-sm tabular-nums',
                  chipInSlot && 'compact:relative',
                )}
              >
                {progress}
                {notSaved > 0 ? (
                  <>
                    {progress ? (
                      <span aria-hidden="true" className={cn(chipInSlot && 'compact:hidden')}>
                        {' · '}
                      </span>
                    ) : null}
                    {/* The dot is hidden from a screen reader, and in a `compact:` band from everyone:
                        without this the two run together, "10 of 121 not saved". */}
                    {progress ? <span className="sr-only">, </span> : null}
                    {/* On a chip: `destructive` is 4.31:1 on the light band, 4.76:1 on the page. */}
                    <span
                      className={cn(
                        ON_BAND_SURFACE_CLASS,
                        'text-destructive rounded px-1',
                        chipInSlot &&
                          'compact:absolute compact:top-full compact:right-0 compact:whitespace-nowrap',
                      )}
                    >
                      {DAY_COPY.notSaved(notSaved)}
                    </span>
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
        {moveLine}
        {workout.description ? (
          <p className={cn('text-muted-foreground text-sm', NAME_WRAP_CLASS)}>
            {workout.description}
          </p>
        ) : null}
        <ul className="flex flex-col gap-3">
          {/* `flatMap`, so every card is keyed in this one list: a nested array is keyed by its place,
              and an item removed above would then remount every card after it. */}
          {runsOf(items, boxes).flatMap(({ box, cards: run }) => {
            const cards = run.map(({ key, item, index }) => (
              <ItemCard
                key={key}
                workout={workout}
                cardKey={cardKeyOf(workoutKey, key)}
                item={item}
                label={labels[index] ?? null}
                cardRef={cardRef}
              />
            ));
            if (box === null) return cards;
            const { item: first, index: firstIndex } = run[0]!;
            // `null` in a box whose superset is gone: it draws nothing of its own. A group of one
            // (only one of its items shown, on a closed day) keeps its container and its rest line,
            // as v12 does, so its label is never unexplained.
            const title = first.superset
              ? DAY_COPY.superset(supersetLetterOf(labels[firstIndex] ?? ''))
              : null;
            const rest = first.superset ? workout.restAfter[first.superset.group] : undefined;
            return (
              // Keyed by its box, never by its group or an item in it: a remount would lose the typed
              // text and un-tick tokens inside. The list keeps its place whether the title shows.
              <li
                key={box}
                className={cn(title !== null && 'border-primary border-l-2 pl-3 narrow:pl-0')}
              >
                {title !== null ? (
                  <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase narrow:pl-[6px]">
                    {title}
                  </p>
                ) : null}
                <ul aria-label={title ?? undefined} className="flex flex-col gap-3">
                  {cards}
                </ul>
                {rest ? (
                  <p
                    className={cn(
                      'text-muted-foreground mt-2 text-sm narrow:pl-[6px]',
                      NAME_WRAP_CLASS,
                    )}
                  >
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

/**
 * The open heading's accessible name: the parts it shows, in order, joined by ", " ("Before
 * practice, Kids S&C, Morning habits"); the program only on a two-program day (`programName`).
 */
function headingLabel(workout: Pick<DayWorkout, 'label' | 'name'>, programName: string | null) {
  return [workout.label, programName, workout.name].filter(Boolean).join(', ');
}

/** A superset label's letter: `A` of `A1`, `AB` of `AB2` (the contract's labels, `supersetLabels`). */
export function supersetLetterOf(label: string): string {
  return label.replace(/\d+$/, '');
}

/** A removed item shown this visit: as the data last listed it, and every entry it was seen holding. */
type RemovedItem = ShownItem & { entries: ReadonlySet<string> };

const entriesOf = (item: DayItem) =>
  item.rows.flatMap((row) => (row.logged ? [row.logged.entryPublicId] : []));

/**
 * The removed items seen so far, brought up to date with the page's. **A removed item is known by its
 * logged entries**, all the data has to tell it by: its prescription's id is gone, and one movement
 * can be removed twice in a day (removed, added back, logged, removed again). An entry keeps its id
 * when it is un-ticked and ticked back, so the item keeps its first key whichever of its sets goes.
 */
function removedSoFar(
  before: readonly RemovedItem[],
  items: readonly DayItem[],
): readonly RemovedItem[] {
  let after = [...before];
  for (const item of items) {
    if (item.prescriptionPublicId !== null) continue;
    const entries = entriesOf(item);
    // Usually none or one. Two that turn out to be one item (another phone ticked back a set this
    // page had not seen, or a purge) become one: a leftover would come back as a card of its own.
    const same = after.filter((r) => entries.some((id) => r.entries.has(id)));
    const now = {
      key: same[0]?.key ?? `removed:${entries[0] ?? item.itemPublicId}`,
      item,
      entries: new Set([...same.flatMap((r) => [...r.entries]), ...entries]),
    };
    after =
      same.length === 0
        ? [...after, now]
        : after.flatMap((r) => (r === same[0] ? [now] : same.includes(r) ? [] : [r]));
  }
  return after;
}

/**
 * The workout's items, plus any **removed item** shown earlier this visit that the page's data has
 * since dropped (D20, D7). A removed item is listed only through its logged rows, so un-ticking all
 * of them drops it from the data; kept here, its rows stay, un-ticked, and can be ticked back. Only
 * on a day that can be written: a read-only day shows the page's data as it is.
 *
 * **Removed items keep the order this visit first saw them in**, after the live ones, whether the
 * data still lists them or not: an un-tick that dropped one from the data would otherwise move its
 * card, and slide another's ✓ under the thumb.
 *
 * With them, the superset box each card sits in (`superset-boxes.ts`).
 */
function useItemsShownThisVisit(workout: DayWorkout) {
  const { readOnly } = useDay();
  const [seen, setSeen] = useState(() =>
    seenAfter({ removed: [], boxes: NO_BOXES }, workout.items),
  );
  // Once per answer from the page, never by comparing keys: two items that shared one never settled.
  if (seen.items !== workout.items) setSeen(seenAfter(seen, workout.items));
  const { boxes, removed } = seen;
  const shown = keyed(workout.items, removed);
  if (readOnly || !workout.scheduled) return { items: shown, boxes };
  const listed = new Set(workout.items.flatMap(entriesOf));
  const live = shown.filter(({ item }) => item.prescriptionPublicId !== null);
  const kept = removed.flatMap(({ key, item, entries }): ShownItem[] => {
    if (workout.items.includes(item)) return [{ key, item }];
    if ([...entries].some((id) => listed.has(id))) return [];
    // Dropped, so no longer logged: its rows say so, and it neither looks done nor shows a pressed ✓.
    // Rows this visit un-ticked keep their numbers and re-tick through the row's own state.
    return [{ key, item: { ...item, rows: item.rows.map((row) => ({ ...row, logged: null })) } }];
  });
  return { items: [...live, ...kept], boxes };
}

/** The page's items with their keys: the prescription's, or a removed item's own (`removedSoFar`). */
function keyed(items: readonly DayItem[], removed: readonly RemovedItem[]): ShownItem[] {
  const keyOf = new Map(removed.map((r) => [r.item, r.key]));
  return items.map((item) => ({
    key: item.prescriptionPublicId ?? keyOf.get(item) ?? `item:${item.itemPublicId}`,
    item,
  }));
}

/** What the visit remembers of a workout's items, brought up to date with the page's. */
function seenAfter(
  before: { removed: readonly RemovedItem[]; boxes: SupersetBoxes },
  items: DayWorkout['items'],
) {
  const removed = removedSoFar(before.removed, items);
  return { items, removed, boxes: boxesAfter(before.boxes, keyed(items, removed)) };
}

/**
 * Whether the workout is started (RG38: a row logged or un-ticked), has a row that stored an entry
 * this visit (`storedThisVisit`, each row's own report), or has a prescribed set's ✓ in flight
 * (`saving`). **A started workout stays started for the visit:** a ✓ un-ticked again leaves a
 * hidden entry, which still counts as started, and the read says so only after `refresh()`. **A ✓
 * in flight is not latched:** one that fails stored nothing, so the workout can still move and the
 * control comes back (correctness review, L1-3). Latching on what a row shows logged, as this did
 * before L1-5, latched an extra or added set's ✓ at the tap, since its save never sets `saving`.
 */
function useStarted(workout: DayWorkout, storedThisVisit: boolean, saving: boolean): boolean {
  // A row counts once a write of it has landed (`stored`, reported by the row), never at the tap:
  // a ✓ that fails stored nothing, an extra or added set's included, whose ✓ never sets `saving`.
  const stored =
    storedThisVisit ||
    workout.items.some((item) => item.rows.some((row) => row.logged !== null || row.unticked));
  const [was, setWas] = useState(stored);
  if (stored && !was) setWas(true);
  return stored || was || saving;
}
