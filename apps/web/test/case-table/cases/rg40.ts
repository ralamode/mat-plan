import { newId } from '@mat-plan/shared';
import { expect } from 'vitest';

import type { Case } from '../case';
import { dueOn, HEAVY_A, MONDAY, MOVE_SOURCE, moved, moverOf, refused, TUESDAY } from '../moves';

/**
 * **RG40: a move retried after another device moved the workout home** (spec § Replay contract). The
 * first device's answer was lost, so it sends the same attempt again. It is told `moved_home`: the
 * workout stays home and no move is made again.
 */

export const rg40: Case = {
  ...MOVE_SOURCE,
  id: 'RG40',
  runners: ['real', 'fake'],
  async steps(t) {
    const heavyA = await moverOf(t, HEAVY_A);
    const lost = newId();
    await heavyA(MONDAY, TUESDAY, { clientId: lost });
    expect(await heavyA(MONDAY, MONDAY)).toStrictEqual(moved(TUESDAY, MONDAY));
    const before = await t.stored?.moves();
    expect(await heavyA(MONDAY, TUESDAY, { clientId: lost })).toStrictEqual(refused('moved_home'));
    expect(await t.stored?.moves()).toStrictEqual(before);
    if (t.stored) expect(await dueOn(t, MONDAY)).toContain(HEAVY_A);
  },
};
