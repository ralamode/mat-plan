import { movementsLogged } from '../../../src/queries/progress/movements-logged';

import { HISTORY_READ_BUDGET_MS, type TimedRead } from './read';

/** The movements an athlete has logged: where Progress starts. */
export const movementsLoggedRead: TimedRead = {
  name: 'movements-logged',
  budgetMs: HISTORY_READ_BUDGET_MS,
  async prepare({ db, scope, profilePublicId }) {
    const run = (search: string | null) => async () =>
      (await movementsLogged(db, { scope, profilePublicId, search, cursor: null }))?.movements
        .length ?? 0;
    return [
      { name: 'all of them', run: run(null) },
      { name: 'a search', run: run('squat') },
    ];
  },
};
