import { MASS_UNITS, type MassUnit, type QuantitySlot } from '@mat-plan/shared';
import type { LoggedWeight } from '@mat-plan/shared/program/weight-check';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { schema } from '../../client';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../../writers/executor';
import { inHousehold } from '../../writers/ownership';
import { assignmentCurrentAsOf } from '../program-assignments';

/** An athlete a prescribed weight is compared for. */
export type WeighedAthlete = { id: number; profilePublicId: string; name: string };

/**
 * Who a program's weights reach (chunk 9 plan R19): this household's live, not archived athletes on
 * it as of `today` or starting later, a last day of today included, each once, earliest made first.
 * Takes the internal id of a block the caller has already proved to be this household's.
 */
export async function athletesOnBlock(
  exec: Executor,
  scope: HouseholdScope,
  blockId: number,
  today: string,
): Promise<WeighedAthlete[]> {
  const a = schema.programAssignments;
  return exec
    .selectDistinct({
      id: schema.profiles.id,
      profilePublicId: schema.profiles.publicId,
      name: schema.profiles.name,
    })
    .from(a)
    .innerJoin(schema.profiles, eq(schema.profiles.id, a.profileId))
    .where(
      and(
        eq(a.blockId, blockId),
        assignmentCurrentAsOf(today),
        inHousehold(scope),
        isNull(schema.profiles.deletedAt),
        isNull(schema.profiles.archivedAt),
      ),
    )
    .orderBy(asc(schema.profiles.id));
}

/** One athlete's logged weights for a movement and slot: `weightsToCheck`'s `logged`. */
export type WeightHistory = (
  profilePublicId: string,
  weight: { itemPublicId: string; slot: QuantitySlot },
) => readonly LoggedWeight[];

/**
 * **What these athletes last lifted**, for the check on a prescribed weight. It reads; the rule
 * (`weightsToCheck`) decides what counts as the last weight.
 *
 * Every live set of a live entry counts, whatever program it was logged in or none. Only the latest
 * day is read, so a long history costs one day's rows: the latest per athlete, movement and slot,
 * **and per never-copy mark**, because the rule skips a marked set and may need an earlier day.
 * ⚠️ When a set stores what its weight counts (`LOAD_BASES`), that joins the partition too, for the
 * same reason, and replaces the `basis: null` below.
 *
 * `athletes` must come from a scoped read (`athletesOnBlock`): the ids are trusted here.
 */
export async function weightHistory(
  exec: Executor,
  athletes: readonly WeighedAthlete[],
  itemPublicIds: readonly string[],
): Promise<WeightHistory> {
  if (athletes.length === 0 || itemPublicIds.length === 0) return () => [];
  const e = schema.entries;
  const q = schema.entrySetQuantities;
  const ranked = exec
    .select({
      profileId: e.profileId,
      itemPublicId: schema.movements.publicId,
      slot: q.slot,
      unit: q.unit,
      value: q.valueNum,
      noCopy: q.noCopy,
      day: e.activityDate,
      dayRank:
        sql<number>`dense_rank() over (partition by ${e.profileId}, ${e.movementId}, ${q.slot}, ${q.noCopy} order by ${e.activityDate} desc)`.as(
          'day_rank',
        ),
    })
    .from(e)
    .innerJoin(schema.movements, eq(schema.movements.id, e.movementId))
    .innerJoin(schema.entrySets, eq(schema.entrySets.entryId, e.id))
    .innerJoin(q, eq(q.entrySetId, schema.entrySets.id))
    .where(
      and(
        inArray(
          e.profileId,
          athletes.map((athlete) => athlete.id),
        ),
        inArray(schema.movements.publicId, [...itemPublicIds]),
        inArray(q.unit, [...MASS_UNITS]),
        isNull(e.deletedAt),
        isNull(schema.entrySets.deletedAt),
        isNull(q.deletedAt),
      ),
    )
    .as('ranked');
  const rows = await exec.select().from(ranked).where(eq(ranked.dayRank, 1));

  const publicIdOf = new Map(athletes.map((athlete) => [athlete.id, athlete.profilePublicId]));
  const key = (profilePublicId: string, itemPublicId: string, slot: string) =>
    `${profilePublicId}:${itemPublicId}:${slot}`;
  const history = new Map<string, LoggedWeight[]>();
  for (const { profileId, itemPublicId, slot, unit, value, noCopy, day } of rows) {
    const at = key(publicIdOf.get(profileId)!, itemPublicId, slot);
    // A mass unit: the query reads no other.
    const mass = unit as MassUnit;
    const set = { value: Number(value), unit: mass, basis: null, day, noCopy: noCopy === true };
    history.set(at, [...(history.get(at) ?? []), set]);
  }
  return (profilePublicId, { itemPublicId, slot }) =>
    history.get(key(profilePublicId, itemPublicId, slot)) ?? [];
}
