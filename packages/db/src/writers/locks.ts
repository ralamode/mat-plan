/**
 * **Every advisory-lock namespace, named once** (FAM-1 caps, C35). A two-key
 * `pg_advisory_xact_lock(namespace, key)` is taken under one of these, so two locks for different
 * purposes never wait on each other by accident. Add a lock here, with its own number, never inline.
 *
 * Transaction-scoped locks only (`_xact_`): the app runs behind PgBouncer, where a session-scoped
 * lock could outlive the request that took it. Call `setLocalLockTimeout` (`executor.ts`) first in
 * the same transaction, so a wait on the lock is bounded.
 *
 * ⚠️ **One session-scoped exception: {@link ADVISORY_LOCK.admitCorrection}.** The admit correction
 * (`scripts/corrections/admit.ts`) holds it with `pg_try_advisory_lock` across Clerk calls, which no
 * transaction may span. It is safe there because the correction is an operator's script on the
 * direct (unpooled) string, never behind PgBouncer, on one dedicated client it checks out for the
 * whole run and releases in `finally`; a run that finds it held refuses rather than waits.
 */
export const ADVISORY_LOCK = {
  /**
   * A household's own items: `newItem` counts and adds them, and `renameHouseholdMovement` renames
   * them, one at a time. Taken only through `lockHouseholdItems` (`writers/program/household-items.ts`).
   */
  householdItems: 600_001,
  /**
   * A household's athletes: `createProfile` counts and adds them one at a time, against
   * `MAX_HOUSEHOLD_ATHLETES` (`writers/profile.ts`).
   */
  householdAthletes: 600_002,
  /**
   * The admit correction: admit, remove and purge, one run at a time (chunk 2w plan D7, RG50(f)).
   * Session-scoped and taken with `pg_try_advisory_lock(namespace, 0)`: see the header.
   */
  admitCorrection: 600_003,
  /**
   * A household's starter copies: `copyStarter` checks for a live copy and writes one, one at a time
   * (spec K11; `writers/program/copy-starter.ts`), so a second tap waits and then finds the first.
   */
  householdStarter: 600_004,
} as const;
