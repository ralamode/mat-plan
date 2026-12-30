import { newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import type { Case } from '../case';
import { HEAVY_A, MONDAY, MOVE_SOURCE, moved, moverOf, SUNDAY, TUESDAY } from '../moves';

/**
 * **RG43: a move home retried after the workout was moved again** (spec § Replay contract). The retry
 * is known by its own id first, so it answers as it did and never clears the newer move. A second move
 * home marks only the newer row; the first one's mark stays, and its retry still answers.
 */

export const rg43: Case = {
  ...MOVE_SOURCE,
  id: 'RG43',
  runners: ['real', 'fake'],
  async steps(t) {
    const heavyA = await moverOf(t, HEAVY_A);
    const [home, homeAgain] = [newId(), newId()];
    const goHome = () => heavyA(MONDAY, MONDAY, { clientId: home });
    const marks = async () => (await t.stored?.moves())?.map((m) => [m.toDay, m.clearedBy]);
    await heavyA(MONDAY, SUNDAY);
    expect(await goHome()).toStrictEqual(moved(SUNDAY, MONDAY));
    expect(await heavyA(MONDAY, TUESDAY)).toStrictEqual(moved(MONDAY, TUESDAY));

    expect(await goHome()).toStrictEqual(moved(SUNDAY, MONDAY));
    if (t.stored)
      expect(await marks()).toStrictEqual([
        [SUNDAY, home],
        [TUESDAY, null],
      ]);
    expect(await heavyA(MONDAY, MONDAY, { clientId: homeAgain })).toStrictEqual(
      moved(TUESDAY, MONDAY),
    );
    expect(await goHome()).toStrictEqual(moved(SUNDAY, MONDAY));
    if (t.stored)
      expect(await marks()).toStrictEqual([
        [SUNDAY, home],
        [TUESDAY, homeAgain],
      ]);
  },
};
