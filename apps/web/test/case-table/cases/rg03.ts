import { expect } from 'vitest';

import type { Case } from '../case';
import {
  CONDITIONING,
  HEAVY_A,
  HEAVY_B,
  MONDAY,
  MOVE_SOURCE,
  moved,
  moverOf,
  refused,
  SUNDAY,
  TODAY,
  TUESDAY,
  WEDNESDAY,
} from '../moves';

/**
 * **RG03: Move back after two moves, and onto a day that has filled** (spec P2, K6). A plain Move back
 * is one more move: a third row, from where the workout was, with no reason of its own. The first two
 * keep theirs. Onto a day two others have been moved to it is `limit_reached`, and nothing changes.
 */

export const rg03: Case = {
  ...MOVE_SOURCE,
  id: 'RG03',
  runners: ['real', 'fake'],
  async steps(t) {
    const heavyA = await moverOf(t, HEAVY_A);
    await heavyA(MONDAY, SUNDAY, { reason: 'travel' });
    await heavyA(MONDAY, TUESDAY, { reason: 'rest' });
    expect(await heavyA(MONDAY, SUNDAY)).toStrictEqual(moved(TUESDAY, SUNDAY));
    const shown = async () =>
      (await t.stored?.moves())?.map((m) => [m.fromDay, m.toDay, m.reason, m.superseded]);
    if (t.stored)
      expect(await shown()).toStrictEqual([
        [MONDAY, SUNDAY, 'travel', true],
        [SUNDAY, TUESDAY, 'rest', true],
        [TUESDAY, SUNDAY, null, false],
      ]);

    expect(await heavyA(MONDAY, TUESDAY)).toStrictEqual(moved(SUNDAY, TUESDAY));
    const heavyB = await moverOf(t, HEAVY_B);
    const conditioning = await moverOf(t, CONDITIONING);
    expect(await heavyB(WEDNESDAY, SUNDAY)).toStrictEqual(moved(WEDNESDAY, SUNDAY));
    expect(await conditioning(TODAY, SUNDAY)).toStrictEqual(moved(TODAY, SUNDAY));
    const before = await t.stored?.moves();
    expect(await heavyA(MONDAY, SUNDAY)).toStrictEqual(refused('limit_reached'));
    expect(await t.stored?.moves()).toStrictEqual(before);
    // Still on Tuesday: the next move leaves from there.
    expect(await heavyA(MONDAY, WEDNESDAY)).toStrictEqual(moved(TUESDAY, WEDNESDAY));
  },
};
