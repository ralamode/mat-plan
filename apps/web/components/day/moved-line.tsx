import { MOVE_REASON_LABELS, type DayPlan } from '@mat-plan/shared';
import Link from 'next/link';

import { INLINE_LINK_CLASS, NAME_WRAP_CLASS, NOTICE_CLASS } from '@/lib/constants';
import { dayOnPage } from '@/lib/date';
import { cn } from '@/lib/utils';

import { DAY_COPY } from './day-copy';
import { dayHref } from './day-href';

/**
 * **The old day's "moved to" lines** (Beta 1 P4; chunk 3a L1-3): one entry per
 * `DayPlan.movedAway` move, in the read's order (the day's home order), all in ONE notice box, as
 * the prototype has it (`index.html`, the day's away lines), so two moved workouts are not two
 * boxes. Each reads "Heavy A moved to Thu, Dec 3" and, on its own line, a "Go to Thu, Dec 3" link at
 * least 44px tall (`INLINE_LINK_CLASS`) to that day's page. On a page about a year back both say the
 * year, as the heading does (`dayOnPage`); the link keeps its whole date on one line.
 *
 * On a day the athlete is on two or more programs the line names the program, as the card's
 * heading does (`programName`). **Who moved it is never shown** (spec § Delta 2). A move with a
 * reason ends with it ("· Travel", `MOVE_REASON_LABELS`). Nothing renders when `movedAway` is absent (a read before chunk 2w) or empty.
 */
export function MovedAwayNotice({
  plan,
  programName,
}: {
  plan: Pick<DayPlan, 'movedAway' | 'profilePublicId' | 'day' | 'today'>;
  /** The program's name on a two-program day, else `null` (the card heading's rule). */
  programName: (programPublicId: string) => string | null;
}) {
  const moves = plan.movedAway ?? [];
  if (moves.length === 0) return null;
  return (
    <ul className={cn(NOTICE_CLASS, NAME_WRAP_CLASS, 'flex flex-col gap-2')}>
      {moves.map((move) => {
        const to = dayOnPage(move.toDay, plan);
        const program = programName(move.programPublicId) ?? undefined;
        return (
          <li
            key={`${move.workoutPublicId} ${move.firstDueDay}`}
            className="flex flex-col items-start"
          >
            <p>
              {DAY_COPY.movedTo(
                move.name,
                to,
                move.reason && MOVE_REASON_LABELS[move.reason],
                program,
              )}
            </p>
            <Link
              href={dayHref(plan.profilePublicId, move.toDay, plan.today)}
              className={cn(INLINE_LINK_CLASS, 'text-foreground w-fit')}
            >
              {DAY_COPY.goTo(dayOnPage(move.toDay, plan, true))}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
