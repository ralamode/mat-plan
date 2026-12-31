import type { MovementHistoryCursor } from '@mat-plan/shared/progress/shapes';

import { movementHistory } from '../../../src/queries/progress/movement-history';

import { HISTORY_READ_BUDGET_MS, type TimedRead } from './read';

/** Every set of one movement, on Progress. The far pages are the main lift's: the last one, reached by its
 * cursor, and the five at once that coming back asks for. */
export const movementHistoryRead: TimedRead = {
  name: 'movement-history',
  budgetMs: HISTORY_READ_BUDGET_MS,
  async prepare({ db, scope, profilePublicId, movements }) {
    const read = (itemPublicId: string, cursor: MovementHistoryCursor | null = null, pages = 1) =>
      movementHistory(db, { scope, profilePublicId, itemPublicId, cursor, pages });
    const found = async (page: ReturnType<typeof read>) => (await page)?.records.length ?? 0;

    const main = movements[0]!.movementPublicId;
    let last: MovementHistoryCursor | null = null;
    for (let next = (await read(main))?.next; next; next = (await read(main, next))?.next)
      last = next;
    return [
      ...movements.map(({ name, movementPublicId }) => ({
        name,
        run: () => found(read(movementPublicId)),
      })),
      { name: 'a main lift, its last page', run: () => found(read(main, last)) },
      { name: 'a main lift, five pages at once', run: () => found(read(main, null, 5)) },
    ];
  },
};
