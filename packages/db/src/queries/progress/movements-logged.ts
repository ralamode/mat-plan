import {
  ENTRY_STATUS,
  foldMovementQuery,
  matchMovementOptions,
  SEED_METRIC_KEYS,
} from '@mat-plan/shared';
import {
  type MovementsCursor,
  type MovementsLogged,
  movementsLoggedSchema,
} from '@mat-plan/shared/progress/shapes';
import { MOVEMENTS_PAGE_SIZE } from '@mat-plan/shared/progress/words';
import { and, eq, exists, isNotNull, isNull, max, sql } from 'drizzle-orm';

import { schema } from '../../client';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../../writers/executor';
import { isLiveProfile } from '../../writers/ownership';
import { isShownEntry, isShownSet, movementIsReadableBy } from './logged-records';

/** By name as a person reads it (case, accents and punctuation aside), then by id, so no two tie. */
type Named = { itemPublicId: string; name: string };
const sortKey = ({ itemPublicId, name }: Named) => [foldMovementQuery(name), name, itemPublicId];
function byName(a: Named, b: Named): number {
  const [x, y] = [sortKey(a), sortKey(b)];
  const at = x.findIndex((part, i) => part !== y[i]);
  return at === -1 ? 0 : x[at]! < y[at]! ? -1 : 1;
}

/**
 * **The movements this athlete has logged, by name, each with its last day** (spec § Reads,
 * `movementsLogged`): where the Progress page starts. `null` when the group has no such athlete.
 *
 * - **The names are the movements' own, as they are now:** the list is of movements, not of what was logged
 *   under them. A record in another group's item (a known data fault) is not listed.
 * - **`search`** is the movement picker's plain match on the name, so "pullups" finds "Pull-Ups". Its other
 *   names and short forms ("rdl") are not searched. The results stay by name. Words with nothing to match on, such as "-", are no search.
 * - **Sorted, searched and cut into pages here, not in SQL:** an athlete logs some tens of movements, and
 *   SQL has no fold like the picker's. One statement finds them all, and the total is counted from it.
 */
export async function movementsLogged(
  exec: Executor,
  args: {
    scope: HouseholdScope;
    profilePublicId: string;
    search: string | null;
    cursor: MovementsCursor | null;
  },
): Promise<MovementsLogged | null> {
  const { entries: e, entrySets: es, movements: m, profiles: p } = schema;
  const [athlete] = await exec
    .select({
      id: p.id,
      hasWeighIns: sql<boolean>`${exists(
        exec
          .select({ one: sql`1` })
          .from(e)
          .where(
            and(
              eq(e.profileId, p.id),
              eq(e.metricKey, SEED_METRIC_KEYS.bodyweight),
              eq(e.status, ENTRY_STATUS.done),
              isNotNull(e.valueNum),
              isNull(e.valueText),
              isNull(e.deletedAt),
            ),
          ),
      )}`,
    })
    .from(p)
    .where(isLiveProfile(args.profilePublicId, args.scope));
  if (!athlete) return null;

  const logged = await exec
    .select({
      itemPublicId: m.publicId,
      name: m.name,
      lastDay: sql<string>`${max(e.activityDate)}`,
    })
    .from(e)
    .innerJoin(es, isShownSet())
    .innerJoin(m, and(eq(m.id, e.movementId), movementIsReadableBy(args.scope)))
    .where(isShownEntry(athlete.id))
    .groupBy(m.id);

  const searching = foldMovementQuery(args.search ?? '') !== '';
  const found = searching ? matchMovementOptions(logged, args.search!).matches : logged;
  const sorted = [...found].sort(byName);
  const after = args.cursor && (await cursorPlace(exec, args.scope, args.cursor, logged));
  const rest = after ? sorted.filter((row) => byName(row, after) > 0) : sorted;
  const movements = rest.slice(0, MOVEMENTS_PAGE_SIZE);
  return movementsLoggedSchema.parse({
    profilePublicId: args.profilePublicId,
    movements,
    total: sorted.length,
    next: rest.length > movements.length ? { itemPublicId: movements.at(-1)!.itemPublicId } : null,
    hasWeighIns: athlete.hasWeighIns,
  });
}

/**
 * The cursor's movement with its name. It may have left the list since the last page, its records deleted,
 * so the group's own query is asked too. Nothing found: the first page, as for any bad cursor.
 */
async function cursorPlace(
  exec: Executor,
  scope: HouseholdScope,
  { itemPublicId }: MovementsCursor,
  logged: readonly Named[],
): Promise<Named | undefined> {
  const listed = logged.find((row) => row.itemPublicId === itemPublicId);
  if (listed) return listed;
  const { movements: m } = schema;
  const [row] = await exec
    .select({ itemPublicId: m.publicId, name: m.name })
    .from(m)
    .where(and(eq(m.publicId, itemPublicId), movementIsReadableBy(scope)));
  return row;
}
