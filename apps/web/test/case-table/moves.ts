import { type MoveReason, newId } from '@mat-plan/shared';
import type { MoveWorkoutResult } from '@mat-plan/shared/program/writes';

import type { Transport } from './case';

/**
 * **What the move cases share** (Beta 1 chunk 2w, 2w6). Every one starts on the source below: a
 * Saturday, for an athlete on the Family program since the Monday before, whose Friday is the day the
 * fake holds. The days are named here because a move names days; the workouts are found by name.
 *
 * The Family program: Heavy A on Monday and Friday, Heavy B on Wednesday and Saturday, Conditioning on
 * Tuesday, Thursday and Saturday, nothing on Sunday.
 */
export const MOVE_SOURCE = {
  layer: 'action',
  as: 'owner',
  from: 'heavy-a-supersets',
  ownAthlete: true,
  action: 'moveWorkout',
} as const;

export const FAMILY = 'Family program';
export const HEAVY_A = 'Heavy A';
export const HEAVY_B = 'Heavy B';
export const CONDITIONING = 'Conditioning';

/** The week gone by, today, and the week ahead. */
export const LAST_MONDAY = '2026-11-09';
export const LAST_TUESDAY = '2026-11-10';
export const LAST_WEDNESDAY = '2026-11-11';
export const FRIDAY = '2026-11-13';
export const TODAY = '2026-11-14';
export const SUNDAY = '2026-11-15';
export const MONDAY = '2026-11-16';
export const TUESDAY = '2026-11-17';
export const WEDNESDAY = '2026-11-18';
export const THURSDAY = '2026-11-19';
export const NEXT_FRIDAY = '2026-11-20';
export const NEXT_SATURDAY = '2026-11-21';

export const moved = (fromDay: string, toDay: string) => ({ ok: true, fromDay, toDay });
export const refused = (reason: Extract<MoveWorkoutResult, { ok: false }>['reason']) => ({
  ok: false,
  reason,
});

/** Moves of `workout` for the case's athlete: a new attempt each, unless `clientId` says otherwise. */
export async function moverOf(t: Transport, workout: string) {
  const { profilePublicId } = await t.readDay();
  const workoutPublicId = await t.workoutNamed(workout);
  return (
    firstDueDay: string,
    toDay: string,
    more: { clientId?: string; reason?: MoveReason } = {},
  ): Promise<MoveWorkoutResult> =>
    t.day.moveWorkout!({
      clientId: newId(),
      profilePublicId,
      workoutPublicId,
      firstDueDay,
      toDay,
      ...more,
    });
}

/** The workouts a day lists as due, by name. */
export async function dueOn(t: Transport, day: string): Promise<string[]> {
  const plan = await t.readDay(day);
  return plan.workouts.filter((w) => w.scheduled).map((w) => w.name);
}
