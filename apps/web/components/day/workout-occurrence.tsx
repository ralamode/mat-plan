'use client';

import { createContext, useContext } from 'react';

/**
 * **Which occurrence a card's Move day control is on** (Beta 1 crossing 1; chunk 3a L1-3). The page
 * hands `DayScreen` one `moveControl` element; each card that can move renders it inside this
 * context, so the control (`app/p/[profileId]/move-day-control.tsx`, around lane P's Move day sheet) knows the
 * workout and K14's `firstDueDay` without lane L importing anything of lane P's.
 *
 * `firstDueDay` is the move's for a workout moved onto this day, and the day itself for one that is
 * not (`dayWorkoutSchema.moved`'s docblock).
 */
export type WorkoutOccurrence = {
  workoutPublicId: string;
  firstDueDay: string;
  /** The workout's name, for the control's accessible name ("Move Heavy A to another day"). */
  name: string;
};

export const WorkoutOccurrenceContext = createContext<WorkoutOccurrence | null>(null);

/** The occurrence of the card this control sits in; `null` outside a card. */
export function useWorkoutOccurrence(): WorkoutOccurrence | null {
  return useContext(WorkoutOccurrenceContext);
}
