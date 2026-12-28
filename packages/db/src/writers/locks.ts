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
 * (`scripts/corrections/admit.ts`) holds it with `pg_try_advisory_lock` across Clerk calls. It is
 * safe there because the correction is an operator's script on the direct (unpooled) string, never
 * behind PgBouncer, on one dedicated client it checks out for the whole run and releases in
 * `finally`; a run that finds it held refuses rather than waits.
 *
 * ⚠️ **And the one transaction that spans a Clerk call: the app's admit** (`src/admit/lock.ts`,
 * `withAdmitLockTx`; the operator Admit screen plan, D1). It takes the SAME key as a transaction lock
 * (`pg_try_advisory_xact_lock`), so it and the correction exclude each other, and keeps the holder
 * open across the Clerk calls. That is allowed there, and nowhere else, because the holder touches no
 * table until its one write (so it holds no table or row lock while it waits), a deadline bounds the
 * Clerk calls, `idle_in_transaction_session_timeout` bounds a frozen function, and the admission is
 * written on the holder itself, so losing the lock and losing the write are one event.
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
   * The admit correction and the app's admit: admit, remove and purge, one run at a time (chunk 2w
   * plan D7, RG50(f)). The correction takes it session-scoped (`pg_try_advisory_lock(namespace, 0)`),
   * the app transaction-scoped (`pg_try_advisory_xact_lock(namespace, 0)`): see the header.
   */
  admitCorrection: 600_003,
  /**
   * A household's starter copies: `copyStarter` checks for a live copy and writes one, one at a time
   * (spec K11; `writers/program/copy-starter.ts`), so a second tap waits and then finds the first.
   */
  householdStarter: 600_004,
} as const;
