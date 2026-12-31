import { WEIGHT_RANGES } from '@mat-plan/shared/progress/words';

import { weightSeries } from '../../../src/queries/progress/weight-series';
import { HISTORY_READ_BUDGET_MS, type TimedRead } from './read';

/** An athlete's weigh-ins over each range, up to the newest day. */
export const weightSeriesRead: TimedRead = {
  name: 'weight-series',
  budgetMs: HISTORY_READ_BUDGET_MS,
  async prepare({ db, scope, profilePublicId, day }) {
    return WEIGHT_RANGES.map((range) => ({
      name: range,
      run: async () =>
        (
          await weightSeries(db, { scope, profilePublicId, range, to: null, today: day })
        )?.series.reduce((n, { readings }) => n + readings.length, 0) ?? 0,
    }));
  },
};
