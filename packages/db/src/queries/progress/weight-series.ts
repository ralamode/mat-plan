import {
  addDays,
  BODYWEIGHT_CONTEXTS,
  DEFAULT_BODYWEIGHT_CONTEXT,
  isoDayDiff,
  isoDaySchema,
} from '@mat-plan/shared';
import { type WeightSeries, weightSeriesSchema } from '@mat-plan/shared/progress/shapes';
import { WEIGHT_RANGES, type WeightRange } from '@mat-plan/shared/progress/words';
import { and, asc, between, eq, gt, lt, lte, max, min, sql } from 'drizzle-orm';

import { schema } from '../../client';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../../writers/executor';
import { isLiveProfile } from '../../writers/ownership';
import { isShownWeighIn } from './logged-records';

/** How many days each range holds, its first and its last among them. */
const RANGE_DAYS = { '3_months': 92, '1_year': 365 } as const satisfies Record<WeightRange, number>;

/** Before this, a day in an address is a bad one: Postgres has no year 0 for a range to start in. */
const OLDEST_DAY = '1900-01-01';

/**
 * **An athlete's weigh-ins over one range, each name its own series** (spec § Reads, `weightSeries`;
 * HP5). `null` when the group has no such athlete.
 *
 * - **Day, value, unit and name, and nothing else.** A weigh-in can carry a note, which is never selected.
 *   Nothing is converted, joined, averaged or compared.
 * - **Ranges run back from `today` end to end, and `to` only says which one:** the one that day falls in. So
 *   no address can pick the first or last day shown, which would read off what an athlete lost between
 *   two days. A link opened after midnight is counted from the new day, so its range can sit a day later.
 *   `range` and `to` come from an address: a bad one is answered with the first.
 * - **`today` is the athlete's day, from the caller.** A weigh-in dated after it is not shown.
 * - **`olderTo` and `newerTo` name the next range that way.** From a range with nothing in it they name the
 *   nearest that has something, so nobody taps through empty ones.
 */
export async function weightSeries(
  exec: Executor,
  args: {
    scope: HouseholdScope;
    profilePublicId: string;
    range: string | null;
    to: string | null;
    today: string;
  },
): Promise<WeightSeries | null> {
  const { entries: e, profiles: p } = schema;
  const { profilePublicId, today } = args;
  const range = WEIGHT_RANGES.find((one) => one === args.range) ?? WEIGHT_RANGES[0];
  const length = RANGE_DAYS[range];
  /** The last day of the range that holds `day`. */
  const endOf = (day: string) =>
    addDays(today, -length * Math.floor(isoDayDiff(today, day) / length));
  const asked = isoDaySchema.safeParse(args.to);
  const toDay =
    asked.success && asked.data >= OLDEST_DAY && asked.data <= today ? endOf(asked.data) : today;
  const fromDay = addDays(toDay, 1 - length);

  const weighIns = () => and(eq(e.profileId, p.id), isShownWeighIn());
  const [athlete] = await exec
    .select({
      id: p.id,
      older: sql<string | null>`${exec
        .select({ day: max(e.activityDate) })
        .from(e)
        .where(and(weighIns(), lt(e.activityDate, fromDay)))}`,
      newer: sql<string | null>`${exec
        .select({ day: min(e.activityDate) })
        .from(e)
        .where(and(weighIns(), gt(e.activityDate, toDay), lte(e.activityDate, today)))}`,
    })
    .from(p)
    .where(isLiveProfile(profilePublicId, args.scope));
  if (!athlete) return null;

  const rows = await exec
    .select({ name: e.context, day: e.activityDate, value: e.valueNum, unit: e.unit })
    .from(e)
    .where(
      and(eq(e.profileId, athlete.id), isShownWeighIn(), between(e.activityDate, fromDay, toDay)),
    )
    .orderBy(asc(e.activityDate));
  // An empty name is the morning's, as the one-a-day index reads it.
  const named = rows.map(({ name, day, value, unit }) => ({
    name: name ?? DEFAULT_BODYWEIGHT_CONTEXT,
    reading: { day, value: Number(value), unit },
  }));
  const names = new Set<string>([...BODYWEIGHT_CONTEXTS, ...named.map(({ name }) => name)]);
  const series = [...names]
    .map((name) => ({
      weighInName: name,
      readings: named.filter((one) => one.name === name).map(({ reading }) => reading),
    }))
    .filter(({ readings }) => readings.length > 0);

  const next = (nearest: string | null, neighbour: string) =>
    nearest === null ? null : rows.length === 0 ? endOf(nearest) : neighbour;
  return weightSeriesSchema.parse({
    profilePublicId,
    range,
    fromDay,
    toDay,
    series,
    olderTo: next(athlete.older, addDays(fromDay, -1)),
    newerTo: next(athlete.newer, addDays(toDay, length)),
  });
}
