import { previousRows } from '../../../src/queries/day/previous';
import { PLANNED_SETS } from '../history';

import { HISTORY_READ_BUDGET_MS, type TimedRead } from './read';

/** What the athlete last did for each set of one exercise: the day page's PREVIOUS. It reads program
 * rows only, so it finds nothing for the movement that stopped before the program began. */
export const previousRowsRead: TimedRead = {
  name: 'previous-rows',
  budgetMs: HISTORY_READ_BUDGET_MS,
  async prepare({ db, profileId, day, movement }) {
    const keys = Array.from({ length: PLANNED_SETS }, (_, i) => ({
      movementId: movement.movementId,
      set: i + 1,
    }));
    return async () => (await previousRows(db, profileId, day, keys)).size;
  },
};
