import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm';

import { schema } from '../client';
import type { HouseholdScope } from '../scope';
import type { Executor } from '../writers/executor';
import { inHousehold, movementInHousehold } from '../writers/ownership';

export type HouseholdMovementRow = {
  publicId: string;
  name: string;
  /** How many live logs of this household's athletes name the item. */
  uses: number;
  createdAt: Date;
};

/**
 * **The items a group made, each with how often it was logged** (`MOV-1`), oldest first. What the
 * rename screen lists (PR 8.6). An item a library movement shadows is listed too: the picker leaves
 * it out, and this is where a person can still find and rename it.
 *
 * ⚠️ **`uses` is not `movement-ownership.ts`'s "referenced".** That census counts every foreign key
 * across all households, hidden rows and prescriptions included, to say whether a row can be deleted.
 * This answers "Logged N times" to a person: live entries on live athletes (archived ones included),
 * in this household only. A log in another household that points here is a data fault, and is not
 * counted: its existence is the other group's.
 */
export async function householdMovementRows(
  exec: Executor,
  { scope }: { scope: HouseholdScope },
): Promise<HouseholdMovementRow[]> {
  const { movements, entries, profiles } = schema;
  const ownAthletes = exec
    .select({ id: profiles.id })
    .from(profiles)
    .where(and(inHousehold(scope), isNull(profiles.deletedAt)));
  return exec
    .select({
      publicId: movements.publicId,
      name: movements.name,
      uses: count(entries.id),
      createdAt: movements.createdAt,
    })
    .from(movements)
    .leftJoin(
      entries,
      and(
        eq(entries.movementId, movements.id),
        isNull(entries.deletedAt),
        inArray(entries.profileId, ownAthletes),
      ),
    )
    .where(and(movementInHousehold(scope), isNull(movements.deletedAt)))
    .groupBy(movements.id)
    .orderBy(asc(movements.createdAt), asc(movements.id));
}
