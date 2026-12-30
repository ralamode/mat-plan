import { newId } from '@mat-plan/shared';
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
 * **RG02: moving one occurrence twice** (spec P2, P3, K6). One active row and one superseded, and the
 * day it left counts nothing toward the cap: two others still fit there. The register's second half,
 * two requests at once, needs two connections: `packages/db/scripts/concurrency/moves.ts`.
 */

export const rg02: Case = {
  ...MOVE_SOURCE,
  id: 'RG02',
  runners: ['real', 'fake'],
  async steps(t) {
    const heavyA = await moverOf(t, HEAVY_A);
    const [first, second] = [newId(), newId()];
    expect(await heavyA(MONDAY, SUNDAY, { clientId: first })).toStrictEqual(moved(MONDAY, SUNDAY));
    expect(await heavyA(MONDAY, TUESDAY, { clientId: second })).toStrictEqual(
      moved(SUNDAY, TUESDAY),
    );
    if (t.stored) {
      const row = { firstDueDay: MONDAY, reason: null, clearedBy: null };
      expect(await t.stored.moves()).toStrictEqual([
        { ...row, changeId: first, fromDay: MONDAY, toDay: SUNDAY, superseded: true },
        { ...row, changeId: second, fromDay: SUNDAY, toDay: TUESDAY, superseded: false },
      ]);
    }

    // Sunday holds two others; a third is one too many, so the count was not simply off.
    const heavyB = await moverOf(t, HEAVY_B);
    const conditioning = await moverOf(t, CONDITIONING);
    expect(await heavyB(WEDNESDAY, SUNDAY)).toStrictEqual(moved(WEDNESDAY, SUNDAY));
    expect(await conditioning(TODAY, SUNDAY)).toStrictEqual(moved(TODAY, SUNDAY));
    expect(await heavyA(MONDAY, SUNDAY)).toStrictEqual(refused('limit_reached'));
  },
};
