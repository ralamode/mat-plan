import { isoDayDiff, MISSED_MOVE_WINDOW_DAYS, type DayPlan } from '@mat-plan/shared';

import { CLOSED_DAY_NOTICE, MISSED_ON_TODAY_NOTICE, NOTICE_CLASS } from '@/lib/constants';

/**
 * Whether a workout missed on this closed day could still be moved from today's page: inside the
 * window, and the day had a program the athlete is still on (`order`, null once they came off it).
 * It cannot say one WAS missed: a closed day's read has no list.
 */
export const missedMovesFromToday = (plan: Pick<DayPlan, 'day' | 'today' | 'programs'>) =>
  isoDayDiff(plan.today, plan.day) <= MISSED_MOVE_WINDOW_DAYS &&
  plan.programs.some((program) => program.order !== null);

/**
 * The notice on a past closed day (`dayPageView`'s `'closed'`): "Past days are locked. Today and
 * yesterday stay open.", then the day's cleared line when it was cleared. Its own component so a
 * test can render it; the page decides WHEN (`dayPageFlags`' `showClosedNotice`).
 */
export function ClosedDayNotice({
  clearedLine,
  missedOnToday = false,
}: {
  clearedLine: string | null;
  /** A workout missed on this day could still be moved from today's page. */
  missedOnToday?: boolean;
}) {
  return (
    <div className={`${NOTICE_CLASS} flex flex-col gap-2`}>
      <p>{CLOSED_DAY_NOTICE}</p>
      {missedOnToday ? <p>{MISSED_ON_TODAY_NOTICE}</p> : null}
      {clearedLine ? <p>{clearedLine}</p> : null}
    </div>
  );
}
