import { newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import type { Case } from '../case';
import {
  dueOn,
  HEAVY_A,
  MONDAY,
  MOVE_SOURCE,
  moved,
  moverOf,
  refused,
  SUNDAY,
  TUESDAY,
} from '../moves';

/**
 * **RG23: moved twice, then home, and both retried** (spec K6, § Replay contract). Every row of the
 * occurrence is cleared and its own day lists it again. The move home's retry answers the same
 * success; the second move's answers `moved_home`, and neither writes.
 */

export const rg23: Case = {
  ...MOVE_SOURCE,
  id: 'RG23',
  runners: ['real', 'fake'],
  async steps(t) {
    const heavyA = await moverOf(t, HEAVY_A);
    const [second, home] = [newId(), newId()];
    await heavyA(MONDAY, SUNDAY, { reason: 'travel' });
    await heavyA(MONDAY, TUESDAY, { clientId: second, reason: 'rest' });
    if (t.stored) expect(await dueOn(t, MONDAY)).not.toContain(HEAVY_A);
    expect(await heavyA(MONDAY, MONDAY, { clientId: home })).toStrictEqual(moved(TUESDAY, MONDAY));

    const after = await t.stored?.moves();
    if (t.stored) {
      expect(after!.map((m) => [m.clearedBy, m.reason])).toStrictEqual([
        [home, null],
        [home, null],
      ]);
      expect(await dueOn(t, MONDAY)).toContain(HEAVY_A);
      expect(await dueOn(t, TUESDAY)).not.toContain(HEAVY_A);
    }
    expect(await heavyA(MONDAY, MONDAY, { clientId: home })).toStrictEqual(moved(TUESDAY, MONDAY));
    expect(await heavyA(MONDAY, TUESDAY, { clientId: second, reason: 'rest' })).toStrictEqual(
      refused('moved_home'),
    );
    expect(await t.stored?.moves()).toStrictEqual(after);
  },
};
