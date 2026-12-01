import { addDays } from '../../day';
import { QUANTITY_SLOT } from '../../quantity-slots';
import type { DayItem, DayPlan } from '../day-shapes';
import { READ_VALUE_ORIGIN, VALUE_ORIGIN, type ValueOrigins } from '../value-origins';
import { dayPlan, deepFreeze, stamped } from './build';
import { fixtureIds } from './ids';
import { FIXTURE_TODAY, seedWorld } from './world';

/**
 * **A day as a LATER build serves it** (Beta 1 spec K5; chunk 0 plan, PR 1), and how this build
 * must read it. It is how the contract proves that a new member later is additive (ADR 0010 §2): a
 * client of this build reads a newer server's day without failing, and without inventing anything.
 *
 * Its permanent home is here. No producer of this build ever makes it, so it is never a pending
 * fixture and never joins `DAY_PLAN_FIXTURES`.
 *
 * It starts from `yesterday-half-done`'s day, built from the fixture world by `dayPlan` as every
 * day fixture is (the world needs no edit: a world cannot hold a later build's member). Heavy A's
 * DB bench press has set 1 logged at 8 × 27.5 lb; that row and its item carry the later build's
 * members. The names are deliberately not G1b's (`load`, `added`), so they stay unknown for good.
 */

const YESTERDAY = addDays(FIXTURE_TODAY, -1);
const DB_BENCH = fixtureIds.item('dbbench');

/** A later build's origin word, slot and field. Unknown to this build, and meant to stay so. */
const LATER_ORIGIN = 'origin_from_a_later_build';
const LATER_SLOT = 'slot_from_a_later_build';
const LATER_REVISION = '2026-11-13T18:00:00.000Z';

/** The day both values start from, as this build's producer makes it: no origins anywhere. */
function baseDay(): DayPlan {
  return structuredClone(dayPlan(stamped(seedWorld()), 'a1', YESTERDAY));
}

/** The DB bench press item of a day, and its logged set 1. Throws if the world has changed. */
function dbBenchSetOne(day: DayPlan): {
  item: DayItem;
  logged: NonNullable<DayItem['rows'][number]['logged']>;
} {
  const item = day.workouts
    .flatMap((workout) => workout.items)
    .find((it) => it.itemPublicId === DB_BENCH);
  const logged = item?.rows.find((row) => row.set === 1)?.logged;
  if (!item || !logged) throw new Error('later-build fixture: DB bench press set 1 is not logged');
  return { item, logged };
}

/** The wire: the base day with the later build's three members added. Typed `unknown` on purpose. */
function laterBuildWire(): unknown {
  const day = baseDay();
  const { item, logged } = dbBenchSetOne(day);
  // The wire is not a `DayPlan`, so it is built as a plain record from here on.
  const wireLogged = logged as unknown as Record<string, unknown> & {
    values: { quantities: unknown[] };
  };
  wireLogged.origins = {
    reps: { origin: VALUE_ORIGIN.typed },
    quantities: [
      { slot: QUANTITY_SLOT.primary, origin: LATER_ORIGIN },
      // The unknown slot's quantity has an origin too, as a later build would send it.
      { slot: LATER_SLOT, origin: VALUE_ORIGIN.typed },
    ],
  };
  wireLogged.values.quantities.push({ slot: LATER_SLOT, unit: 'lb', value: 5 });
  wireLogged.revision = LATER_REVISION;
  (item as unknown as Record<string, unknown>).revision = LATER_REVISION;
  return day;
}

/**
 * The same day as this build must read it, **written out by hand** from the base day, never taken
 * from the schema under test: the unknown origin reads `unknown`, the quantity in the unknown slot
 * and its origin are gone, and neither `revision` is there.
 */
function laterBuildAsRead(): DayPlan {
  const day = baseDay();
  const { logged } = dbBenchSetOne(day);
  const origins: ValueOrigins = {
    reps: { origin: VALUE_ORIGIN.typed },
    quantities: [{ slot: QUANTITY_SLOT.primary, origin: READ_VALUE_ORIGIN.unknown }],
  };
  logged.origins = origins;
  return day;
}

/** A day as a later build serves it: an unknown origin, an unknown slot, and an unknown field. */
export const LATER_BUILD_DAY_WIRE: unknown = deepFreeze(laterBuildWire());

/** `LATER_BUILD_DAY_WIRE` as this build reads it, through `tolerantDayPlanSchema`. */
export const laterBuildDayAsRead: DayPlan = deepFreeze(laterBuildAsRead());
