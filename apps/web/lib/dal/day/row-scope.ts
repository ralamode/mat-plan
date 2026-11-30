import 'server-only';

import { isLiveProfile, schema, type HouseholdScope } from '@mat-plan/db';
import { uuidSchema } from '@mat-plan/shared';

import { db } from '../db';
import { getHouseholdScope, reportScopeMiss, SCOPE_MISS_ACTION } from '../household';

/**
 * **The one household resolve of a row write, and the athlete in it** (PERF-3 PR 2a,
 * [plan](../../../../../docs/plans/perf-3b-page-rerender.md) → "PR 2 (2a, 2b)").
 *
 * The four row writes (✓, un-✓, re-✓, Change) call this first and hand its scope to lane E's writer
 * and to `reportRowMiss`. Until 2a the ACTION resolved the athlete with `getProfileByPublicId`
 * and then the DAL resolved the scope again: React's `cache()` does not share inside a Server
 * Action, so every write paid for Clerk's `auth()` and the membership lookup twice
 * (`docs/lessons.md` → Next.js 16).
 *
 * - 🔴 **It is a household RESOLVER, so it never leaves `lib/dal`** (`write-path.md` invariant 2).
 *   It hands back a `HouseholdScope`, exactly as `getHouseholdScope()` does, so it is listed in
 *   `packages/db/src/scope.test.ts` → `SCOPE_RESOLVERS`: guard 5 fails a source file outside
 *   `lib/dal` that names it (an import or a call) and a `lib/dal` file that re-exports or assigns it
 *   under another name, and `lib/dal/scoped.test.ts` counts `await rowScope(…)` as a resolved scope.
 *   Keep its name: a renamed copy is exactly what the guard refuses. The action hands the parsed input down; nothing above `lib/dal` holds a scope.
 * - **An athlete not in the scope means no writer call.** One read, `isLiveProfile(id, scope)`, the
 *   predicate `getProfileByPublicId` and the writer's `openProfile` both use: unknown, deleted and
 *   another household's athlete all answer `null`, and the caller answers `not_found`, the bytes it
 *   answered when the action refused. The writer still checks the athlete again inside its
 *   transaction (`openProfile`), so an athlete removed between the two reads is refused there.
 * - **A miss is reported here, once, as `getProfileByPublicId` reported it** (`resolve_profile`,
 *   ADR 0006 obligation 3), with no scope (`no_scope`, bounded per principal) or with one
 *   (`cross_household` / `unknown_resource`). Only on the miss path: a ✓ that saves pays nothing.
 * - Only the `public_id` is selected: what the action read before (`routine`, the `EXISTS` for
 *   "has history") is the page's, and no write read it.
 */
export async function rowScope(profilePublicId: string): Promise<HouseholdScope | null> {
  // As `getProfileByPublicId` does: an id that is not a uuid is `null` with no query and NO report
  // (it probes no id, so it is not a scope miss). The row schemas already refuse one
  // (`lowerCaseUuidSchema`), so this is for a caller that has not parsed: without it Postgres
  // throws 22P02 on the `uuid` comparison, and the write reaches `error.tsx` unreported.
  if (!uuidSchema.safeParse(profilePublicId).success) return null;
  const scope = await getHouseholdScope();
  if (scope) {
    const [athlete] = await db
      .select({ publicId: schema.profiles.publicId })
      .from(schema.profiles)
      .where(isLiveProfile(profilePublicId, scope))
      .limit(1);
    if (athlete) return scope;
  }
  await reportScopeMiss({ action: SCOPE_MISS_ACTION.resolveProfile, profilePublicId });
  return null;
}
