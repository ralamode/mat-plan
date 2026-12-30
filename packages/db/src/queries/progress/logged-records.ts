import { ENTRY_STATUS, SEED_METRIC_KEYS } from '@mat-plan/shared';
import { and, eq, isNotNull, isNull, ne, or } from 'drizzle-orm';

import { schema } from '../../client';
import type { HouseholdScope } from '../../scope';
import { movementInHousehold, movementIsGlobal } from '../../writers/ownership';

/**
 * **The records Progress reads** ([S4's plan](../../../../../docs/plans/beta1-g2-s4-progress.md) § Which
 * sets count): this athlete's live entries of a movement, not skipped. One rule, so the list of movements
 * never offers one whose page is empty.
 *
 * ⚠️ Half of it: the query must also join a live set (`isShownSet`). Takes the internal profile id the
 * caller has already proved live in its scope.
 */
export function isShownEntry(profileId: number) {
  return and(
    eq(schema.entries.profileId, profileId),
    isNotNull(schema.entries.movementId),
    isNull(schema.entries.deletedAt),
    ne(schema.entries.status, ENTRY_STATUS.skipped),
  );
}

/** The other half, as a join's condition: a live set of the entry that was done. */
export function isShownSet() {
  return and(
    eq(schema.entrySets.entryId, schema.entries.id),
    isNull(schema.entrySets.deletedAt),
    ne(schema.entrySets.status, ENTRY_STATUS.skipped),
  );
}

/**
 * **A weigh-in Progress shows:** live, done and a number, as the day page's "Last time" reads one
 * (`last-bodyweight.ts`). The list's `hasWeighIns` and `weightSeries` share it, so a link opens on nothing
 * only when every weigh-in is dated after today.
 * ⚠️ It names no athlete: the query must.
 */
export function isShownWeighIn() {
  return and(
    eq(schema.entries.metricKey, SEED_METRIC_KEYS.bodyweight),
    eq(schema.entries.status, ENTRY_STATUS.done),
    isNotNull(schema.entries.valueNum),
    isNull(schema.entries.valueText),
    isNull(schema.entries.deletedAt),
  );
}

/**
 * A movement whose name this group may read: the library's or its own. An entry can point at another
 * group's item (a known data fault), and that group's name must not show here. ⚠️ Not
 * `movementIsAvailableTo`, which also wants the movement live: retiring one does not unwrite its history.
 */
export function movementIsReadableBy(scope: HouseholdScope) {
  return or(movementIsGlobal(), movementInHousehold(scope));
}
