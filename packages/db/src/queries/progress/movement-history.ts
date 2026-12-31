import { ENTRY_STATUS, SET_STATUS } from '@mat-plan/shared';
import type { LoggedRecord } from '@mat-plan/shared/history/shapes';
import { HISTORY_PAGES_MAX } from '@mat-plan/shared/history/words';
import {
  type MovementHistory,
  type MovementHistoryCursor,
  movementHistorySchema,
} from '@mat-plan/shared/progress/shapes';
import { MOVEMENT_HISTORY_PAGE_SIZE } from '@mat-plan/shared/progress/words';
import { and, asc, desc, eq, isNull, lt, ne, or, sql } from 'drizzle-orm';

import { schema } from '../../client';
import type { HouseholdScope } from '../../scope';
import type { Executor } from '../../writers/executor';
import { isLiveProfile } from '../../writers/ownership';
import { extraValuesOf, isExtraEntry } from '../day/extras';
import { entrySessionIsItsAthletes } from '../day/program-rows';
import { type LiveSet, readLiveSets } from '../live-sets';
import { isShownEntry, isShownSet, movementIsReadableBy } from './logged-records';

/** Sort after every real id and set number: a record with no workout, or no set number, is last. */
const LAST_ID = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
const LAST_SET = 2_147_483_647;

/**
 * **Every record of one movement, newest day first** (spec § Reads, `movementHistory`; HP4, HP7).
 *
 * `null`, the caller's 404, for all of: no such athlete in this group, another group's movement, a
 * movement that does not exist, and one this athlete never logged. The four look the same. A movement
 * whose every record is hidden is an empty page.
 *
 * - **A record is a set, or a whole extra.** An old strength entry of three sets is three records; an extra
 *   of three sets is one, as the day page shows it.
 * - **Within a day** (`movementHistoryCursorSchema`): by the recorded workout, the item in it, then the set's
 *   number, which is the prescription's where there is one. Records in no workout come last. Nothing here
 *   is a value or a time a person can correct, so a correction never moves a record.
 * - **`pages`** reads several at once, for coming back to a place further down (AX6); never past the most
 *   the contract allows.
 *
 * Three statements for the page after the one that settles whose movement it is: which records, then
 * `readLiveSets`' two. No note is selected.
 */
export async function movementHistory(
  exec: Executor,
  args: {
    scope: HouseholdScope;
    profilePublicId: string;
    itemPublicId: string;
    cursor: MovementHistoryCursor | null;
    pages?: number;
  },
): Promise<MovementHistory | null> {
  const { entries: e, entrySets: es, movements: m, prescriptions: rx, profiles: p } = schema;
  const { sessions: s } = schema;
  const [asked] = await exec
    .select({ profileId: p.id, movementId: m.id, name: m.name })
    .from(p)
    .innerJoin(m, eq(m.publicId, args.itemPublicId))
    .where(
      and(
        isLiveProfile(args.profilePublicId, args.scope),
        movementIsReadableBy(args.scope),
        // Hidden ones count: "you deleted them all" is not "never logged". One only ever skipped does not.
        // ⚠️ Not `exists`: Postgres answers that by reading every group's entries. Newest first
        // keeps it on the athlete's own, by their day index (`docs/performance-ledger/movement-history.md`).
        sql`${exec
          .select({ one: sql`1` })
          .from(e)
          .where(
            and(eq(e.profileId, p.id), eq(e.movementId, m.id), ne(e.status, ENTRY_STATUS.skipped)),
          )
          .orderBy(desc(e.activityDate))
          .limit(1)} is not null`,
      ),
    );
  if (!asked) return null;

  // Each record once, with its place. DISTINCT makes an extra's sets one record: `set` and `setId`
  // are `null` on all of them. The sort and the cursor both read these columns, so they cannot differ.
  const isExtra = sql`(${isExtraEntry()})`;
  const setNumber = sql`case when ${isExtra} then null else coalesce(${e.prescriptionSet}, ${es.idx}) end`;
  const r = exec
    .selectDistinct({
      entryId: e.id,
      entryPublicId: e.publicId,
      day: e.activityDate,
      sessionPlace: sql<string>`coalesce(${s.publicId}, ${LAST_ID}::uuid)`.as('session_place'),
      itemKey: sql<string>`coalesce(${rx.publicId}, ${args.itemPublicId}::uuid)`.as('item_key'),
      setPlace: sql<number>`coalesce(${setNumber}, ${LAST_SET}::int)`.as('set_place'),
      setId: sql`case when ${isExtra} then null else ${es.id} end`.mapWith(Number).as('set_id'),
    })
    .from(e)
    .innerJoin(es, isShownSet())
    // In the ON: a session that is another athlete's, or hidden, lends no place, and the record stays.
    .leftJoin(s, and(eq(s.id, e.sessionId), entrySessionIsItsAthletes(), isNull(s.deletedAt)))
    .leftJoin(rx, eq(rx.id, e.prescriptionId))
    .where(and(isShownEntry(asked.profileId), eq(e.movementId, asked.movementId)))
    .as('records');

  const { cursor } = args;
  const size =
    MOVEMENT_HISTORY_PAGE_SIZE * Math.min(Math.max(args.pages ?? 1, 1), HISTORY_PAGES_MAX);
  const found = await exec
    .select()
    .from(r)
    .where(
      cursor === null
        ? undefined
        : or(
            lt(r.day, cursor.day),
            and(
              eq(r.day, cursor.day),
              sql`(${r.sessionPlace}, ${r.itemKey}, ${r.setPlace}, ${r.entryPublicId}) >
                (${cursor.sessionPublicId ?? LAST_ID}::uuid, ${cursor.itemKey}::uuid,
                 ${cursor.set ?? LAST_SET}::int, ${cursor.entryPublicId}::uuid)`,
            ),
          ),
    )
    .orderBy(
      desc(r.day),
      asc(r.sessionPlace),
      asc(r.itemKey),
      asc(r.setPlace),
      asc(r.entryPublicId),
    )
    .limit(size + 1);

  const page = found.slice(0, size);
  const sets = new Map<number, LiveSet[]>();
  for (const row of await readLiveSets(exec, [...new Set(page.map((r) => r.entryId))])) {
    sets.set(row.entryId, [...(sets.get(row.entryId) ?? []), row]);
  }
  const last = page.at(-1);
  return movementHistorySchema.parse({
    profilePublicId: args.profilePublicId,
    itemPublicId: args.itemPublicId,
    name: asked.name,
    records: page.flatMap((place) => {
      const record = recordOf(place, sets.get(place.entryId) ?? []);
      return record ? [{ day: place.day, entryPublicId: place.entryPublicId, record }] : [];
    }),
    next:
      last && found.length > size
        ? {
            day: last.day,
            sessionPublicId: last.sessionPlace === LAST_ID ? null : last.sessionPlace,
            itemKey: last.itemKey,
            set: last.setPlace === LAST_SET ? null : last.setPlace,
            entryPublicId: last.entryPublicId,
          }
        : null,
  });
}

/**
 * One place in the list as what was logged there. `null` when its sets were hidden after the places were
 * read: the record is gone, so it is left out, as the next load would.
 */
function recordOf(
  place: { setId: number | null; setPlace: number },
  sets: readonly LiveSet[],
): LoggedRecord | null {
  if (place.setId === null) {
    return sets.length === 0 ? null : { kind: 'extra', ...extraValuesOf(sets) };
  }
  const stored = sets.find((s) => s.id === place.setId);
  if (!stored) return null;
  return {
    kind: 'set',
    set: place.setPlace,
    values: {
      ...(stored.reps === null ? {} : { reps: stored.reps }),
      quantities: stored.quantities.map(({ slot, unit, value }) => ({ slot, unit, value })),
    },
    ...(stored.status === SET_STATUS.sub_failure ? { fellShort: true as const } : {}),
    ...(stored.isBand ? { band: true as const } : {}),
  };
}
