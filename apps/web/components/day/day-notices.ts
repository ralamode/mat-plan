import { ON_PROGRAM, showsOnlyLogged, type DayPlan } from '@mat-plan/shared';

import { PROGRAM_COPY } from './day-copy';

/*
 * The day screen's notices, as pure functions of the plan. No directive: a server component (the
 * "not on a program" notice, the page at 12c) may call them, which an export of the `'use client'`
 * `day-screen.tsx` could not.
 *
 * "Shows only what was logged" is the contract's `showsOnlyLogged` (C23): an older day, and an
 * archived athlete's today or yesterday. The resolver, the fixtures and these notices read that one
 * test, so the rest line and the "No workouts logged" line can never both show.
 */

/**
 * The rest-day line (FAM-1 step 13d), worded as v12 has it (maintainer, 2026-11-16): when every
 * program the athlete is on rests, "Rest day. Nothing is scheduled on Sundays."; when some rest on a
 * day with two or more, "Rest day on Family program."
 *
 * 🔴 **Never on a day that shows only what was logged** (`showsOnlyLogged`: an older day, and an
 * archived athlete's today or yesterday). Such a day lists only workouts with a logged row
 * (`dayPlanSchema`), so there a program with no workout means *skipped*, not rest, and calling it
 * a rest day would mislead a parent reading back (UX panel, 13d); it says "No workouts logged"
 * instead. A workout that left the week is not a scheduled one, so it does not make its program
 * "not resting". The all-rest line is v12's notice box, since it is then the only thing in the
 * section.
 */
export function restNotice(plan: DayPlan): { text: string; allRest: boolean } | null {
  if (plan.onProgram !== ON_PROGRAM.yes || showsOnlyLogged(plan)) return null;
  // A program whose workout moved away is not resting: its "moved to" line says where it went (P4).
  const resting = plan.programs.filter(
    (program) =>
      !plan.workouts.some((w) => w.scheduled && w.programPublicId === program.programPublicId) &&
      !plan.movedAway?.some((m) => m.programPublicId === program.programPublicId),
  );
  if (resting.length === 0) return null;
  if (resting.length === plan.programs.length) {
    // v12 says it only on an empty day: a logged workout that left the week is something to see.
    return plan.workouts.length === 0
      ? { text: PROGRAM_COPY.restAll(plan.day), allRest: true }
      : null;
  }
  return plan.programs.length >= 2
    ? { text: PROGRAM_COPY.restSome(resting.map((p) => p.name)), allRest: false }
    : null;
}

/**
 * The "No workouts logged" line (maintainer, 2026-11-17): on a day that shows only what was logged,
 * for an athlete on a program, with no workouts. The rest line's twin, so never shown with it.
 */
export function nothingLoggedNotice(plan: DayPlan): string | null {
  // A day whose workout moved away says so instead: "nothing logged" would read as missed (P4).
  return plan.onProgram === ON_PROGRAM.yes &&
    showsOnlyLogged(plan) &&
    plan.workouts.length === 0 &&
    !plan.movedAway?.length
    ? PROGRAM_COPY.nothingLogged(plan.day, plan.today)
    : null;
}

/**
 * What the day page shows around the screen (FAM-1 12c; maintainer, 2026-11-17), as a pure
 * function so it is tested here rather than only in the async page, which Vitest cannot render.
 *
 * - `notice`: the ONE state notice, above the program line: archived, else coming up on a future
 *   day, else the closed-day sentence. A future day whose programs all rest shows none: the screen's
 *   rest line ("Rest day. Nothing is scheduled on Sundays.") is the whole story, and "You can log it
 *   on the day" would be false (12c review).
 * - `sections`: Bodyweight and Life, not on a future day (nothing has happened there).
 * - `screen`: `DayScreen`, not for an athlete on no program with no rows and no extras (an empty
 *   landmark). Extras alone show it, so they can be seen and removed (BETA1-G1 2w8).
 */
export function dayPageView(
  plan: DayPlan,
  page: { future: boolean; showClosedNotice: boolean; archived: boolean },
): { notice: 'archived' | 'comingUp' | 'closed' | null; sections: boolean; screen: boolean } {
  const notice = page.archived
    ? 'archived'
    : page.future
      ? // Nothing left on it (all resting, or what was due moved away): nothing to log on the day.
        restNotice(plan)?.allRest || plan.workouts.length === 0
        ? null
        : 'comingUp'
      : page.showClosedNotice
        ? 'closed'
        : null;
  return {
    notice,
    sections: !page.future,
    screen:
      plan.onProgram === ON_PROGRAM.yes || plan.workouts.length > 0 || Boolean(plan.extras?.length),
  };
}

/**
 * Look-ahead goes forward only while the athlete is on a program (plan §9): a future day they are
 * not on one renders today instead, as every future day did before 12c.
 */
export function lookAheadFallsBack(plan: DayPlan): boolean {
  return plan.future && plan.onProgram !== ON_PROGRAM.yes;
}

/**
 * Whether "Not on a program." links to Programs (FAM-1 15): for a live athlete, on any day
 * (maintainer, 2026-11-19). The notice shows only when the athlete has no CURRENT program (`never`;
 * one put on since reads `not-this-day`), so the link fixes what the parent is looking at even from a
 * past day. An archived athlete cannot be put on one (the writer takes live athletes only,
 * `lockAthletes`).
 *
 * ⚠️ **Not `plan.writable`**: the day plays no part, and a closed past day still links.
 */
export function offersProgramsLink(page: { archived: boolean }): boolean {
  return !page.archived;
}

/**
 * Whether today's page says "Starts on a program tomorrow." in place of "Not on a program on this
 * day" (D46; maintainer, 2026-11-19): on TODAY, a live athlete on no program today
 * (`not-this-day`) with one from tomorrow. On today, `canGoForward` is exactly "a live assignment
 * covers tomorrow" (the contract's `canGoForward`, `day < today || onNextDay`; confirmed by lane E,
 * 2026-11-19), and `writable` is false for an archived athlete.
 *
 * 🔴 **`day === today` is load-bearing**: `canGoForward` is true on EVERY past day, so without it
 * yesterday's page (still writable) would say "tomorrow" for a program that starts the day after
 * today.
 */
export function startsTomorrow(plan: DayPlan): boolean {
  return (
    plan.onProgram === ON_PROGRAM['not-this-day'] &&
    plan.writable &&
    plan.day === plan.today &&
    plan.canGoForward
  );
}

/** Whether a move put a workout on this day or took one off it, so the day is not its weekday's. */
export const movesTouch = (plan: Pick<DayPlan, 'workouts' | 'movedAway'>) =>
  !!plan.movedAway?.length || plan.workouts.some((w) => w.moved);
