import type { Weekday } from '@mat-plan/shared';
import { expect } from 'vitest';

import type { Case } from '../case';
import {
  FAMILY,
  HEAVY_A,
  LAST_MONDAY,
  MOVE_SOURCE,
  moved,
  moverOf,
  NEXT_FRIDAY,
  refused,
  THURSDAY,
  TODAY,
} from '../moves';

/**
 * **RG45: Move back once the program no longer has the workout on its own day** (spec P2). It is
 * `not_scheduled`, for a day still ahead and for a missed one, and the workout stays where it was
 * moved. The day it is on, read again, offers no Move back.
 */

export const rg45: Case = {
  ...MOVE_SOURCE,
  id: 'RG45',
  runners: ['real'],
  only: 'it edits the program, and the day fake holds no program editor',
  async steps(t) {
    const heavyA = await moverOf(t, HEAVY_A);
    /** Move it, take it off its own weekday, and ask for it back. */
    const strand = async (firstDueDay: string, toDay: string, weekday: Weekday) => {
      expect(await heavyA(firstDueDay, toDay)).toStrictEqual(moved(firstDueDay, toDay));
      const movedKey = async () =>
        (await t.readDay(toDay)).workouts.find((w) => w.name === HEAVY_A)?.moved;
      expect(await movedKey()).toMatchObject({ firstDueDay, canMoveBack: true });
      await t.takeOffWeek!(FAMILY, HEAVY_A, weekday);
      const before = await t.stored!.moves();
      expect(await heavyA(firstDueDay, firstDueDay)).toStrictEqual(refused('not_scheduled'));
      expect(await t.stored!.moves()).toStrictEqual(before);
      const after = await movedKey();
      expect(after).toMatchObject({ firstDueDay });
      expect(after).not.toHaveProperty('canMoveBack');
    };
    await strand(NEXT_FRIDAY, THURSDAY, 5);
    await strand(LAST_MONDAY, TODAY, 1);
  },
};
