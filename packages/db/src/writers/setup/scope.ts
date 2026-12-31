import { HOUSEHOLD_ROLE } from '@mat-plan/shared';

import { type HouseholdScope, makeHouseholdScope } from '../../scope';

/**
 * **The scope of the household setup has just made** (Beta 1 G1, chunk 2w plan, 2w1). The third
 * named constructor beside `householdScopeForRequest` and `householdScopeForScript`, and private to
 * `writers/setup/`: neither barrel publishes it.
 *
 * Why setup needs one at all: the owner membership is written through `insertHouseholdMember`
 * (`writers/ownership.ts`), which takes a `HouseholdScope` so that only `ownership.ts` unwraps an id
 * into a row. Setup has no request scope to derive (the caller has no household yet, which is the
 * point), and the script constructor is for callers with no request.
 *
 * 🔴 **Its one legitimate argument is the id the same transaction's `INSERT INTO households …
 * RETURNING id` gave**, and its one caller is `setup-household.ts` (pinned by `src/scope.test.ts`).
 * An id from anywhere else (the request, a lookup, a constant) would make a stranger the owner of
 * an existing household; `db:verify` proves the membership lands in the household the admission
 * records (mutation 936).
 *
 * The role is `owner`, not a parameter: the adult who sets a household up owns it (K13).
 */
export function setupScope(householdId: number): HouseholdScope {
  return makeHouseholdScope(householdId, HOUSEHOLD_ROLE.owner, 'setupScope');
}

/**
 * **The scope of the household an invite is for** (`JOIN-1`, `docs/plans/beta1-join.md` J2). The fourth
 * named constructor, as private as {@link setupScope} and for the same reason: the joiner has no
 * household yet, so there is no request scope to derive.
 *
 * 🔴 **Its one legitimate argument is the `household_id` the join's own `UPDATE admissions …
 * RETURNING` gave**, the household the consumed invite names, and its one caller is
 * `join-household.ts` (pinned by `src/scope.test.ts`).
 *
 * The role is `owner`: every adult is one until gate 2's roles (D17), whose slice changes this line.
 */
export function joinScope(householdId: number): HouseholdScope {
  return makeHouseholdScope(householdId, HOUSEHOLD_ROLE.owner, 'joinScope');
}
