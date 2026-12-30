import { ENTRY_STATUS } from '@mat-plan/shared';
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
 * A movement whose name this group may read: the library's or its own. An entry can point at another
 * group's item (a known data fault), and that group's name must not show here. ⚠️ Not
 * `movementIsAvailableTo`, which also wants the movement live: retiring one does not unwrite its history.
 */
export function movementIsReadableBy(scope: HouseholdScope) {
  return or(movementIsGlobal(), movementInHousehold(scope));
}

/**
 * An extra, on any day: `extraOf`'s rule (`queries/day/extras.ts`) without its athlete and day, which take
 * one day only. ⚠️ A second spelling of that rule, so the two change together; `db:verify` holds this one
 * to what `addExtra` writes.
 */
export function isExtraEntry() {
  return and(
    isNotNull(schema.entries.movementId),
    isNull(schema.entries.sessionId),
    isNull(schema.entries.prescriptionId),
    isNull(schema.entries.prescriptionSet),
    isNull(schema.entries.kind),
  );
}
