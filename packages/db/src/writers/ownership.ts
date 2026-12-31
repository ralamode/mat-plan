import { and, asc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { TrackingType } from '@mat-plan/shared';
import type { StarterSlug } from '@mat-plan/shared/program/starters';

import { schema } from '../client';
import {
  type AudienceStatementVersion,
  foldName,
  HOUSEHOLD_ROLE,
  type HouseholdRole,
  isCurrentAudienceStatement,
  newId,
  PROGRAM_BLOCK_KIND,
  type ProgramBlockKind,
  programBlockKindSchema,
  type ProfileKind,
} from '@mat-plan/shared';
import type { HouseholdScope, OwnerScope } from '../scope';
import { setLocalLockTimeout, type Executor } from './executor';

/**
 * The ownership predicates every guarded write shares (V1-24 PR 1b; household-scoped since TEN-1 1b),
 * and the one exclusive lock on an athlete (`lockProfileExclusive`).
 *
 * ## Why these are named rather than re-typed
 *
 * `and(eq(profiles.publicId, …), isNull(profiles.deletedAt))` appeared **eleven** times across the
 * writers, the queries and the app DAL. `queries/program-day.ts` already argues the case against
 * itself, one function down:
 *
 * > *"THE ownership predicate … Named once and used by BOTH sub-selects below … so the two can never
 * > drift into scoping by different rules — which is exactly how a BOLA hole gets introduced by a
 * > later edit."*
 *
 * That reasoning does not stop at a function boundary. AGENTS.md: *"Reuse small logic too — a
 * validation/derivation used in two places becomes one exported helper, not a copy-paste."* This is a
 * **security** predicate, which is the strongest case there is for single-sourcing it.
 *
 * ⚠️ Extracted here with **two** consumers, not speculatively: the old set-edit writer converted to
 * a caller in the same PR, and LEGACY-1 deleted it. This helper's live proofs are `db:verify`'s
 * V1-24 1b, including (j), the soft-deleted profile, and TEN-1 1b's `ownedEntryIds` read-matrix
 * row. `listEntriesForDay` (the app DAL's day read) joined in DAL-1, one of the two sites that had
 * skipped the soft-delete half.
 *
 * ## TEN-1 1b — the third conjunct IS the tenancy seam
 *
 * `isLiveProfile` now takes a **required** `HouseholdScope` and emits `profiles.household_id = $n`
 * alongside its existing two conjuncts. The parameter is required and positional **on purpose**: it
 * makes every unconverted call site a **compile error**, which is the plan's primary safety
 * mechanism — `docs/milestones/beta-1.md` § 2 names a missed scope as a cross-family leak, and
 * `docs/plan.md` → DAL-2 has watched this predicate drift once already (*"DAL-1 is what drift looks
 * like"*). An optional or defaulted parameter is the single change that would make a missed site
 * invisible, which is why `packages/db/src/scope.test.ts` fails on one.
 *
 * ## TEN-1 1c — the hand-written count is ZERO
 *
 * 1c converted the tail: `logCheckinEntries`, the legacy strength writer's resolve (since deleted),
 * `programDayRows`'s `isThisProfile`, `export-month`'s three reads, and `seed.ts`'s plural variant
 * (`inArray` where this has `eq`, so it takes `inHousehold` directly — the household half, from the
 * one function allowed to unwrap the scope). **There is no copy of this predicate left in
 * `packages/db/src/**` or `apps/web/lib/dal/**`** (bar the probe below). 1d's structural guard,
 * `apps/web/lib/dal/scoped.test.ts`, inspects **only** `apps/web/lib/dal/*.ts`; `packages/db/src`
 * is held by `scope.test.ts`'s containment rules and by `db:verify`, not by a text scan.
 *
 * ## TEN-1 1d — zero in `lib/dal`, `packages/db/src` and the corrections registry
 *
 * ⚠️ **Not zero everywhere.** `apps/web/scripts/screenshot-ephemeral.ts` still hand-writes
 * `eq(schema.profiles.publicId, SEED_PROFILE_PUBLIC_ID)` to stage screenshot fixtures. It is an
 * exception, not a leak: it only ever runs against the throwaway database it provisions itself, and
 * nothing inspects it.
 *
 * 1c left three copies in `packages/db/scripts/corrections/registry.ts` — a verbatim pre-1c predicate
 * in `kbSwingsLoadRepsSwap`, and `inHousehold`'s body hand-written twice in `nullRoutineToFull` — and
 * said so rather than claiming them away, because they sit outside the domain 1d's `lib/dal` guard
 * inspects and `scope.test.ts`'s "exactly one module reads `scope.householdId`" could not see them
 * (they named a raw id, not a scope). **1d converted all three.** A correction now resolves its
 * household into a `HouseholdScope` (`liveHouseholdScope`) and rides `isLiveProfile` where there is a
 * `public_id` and `inHousehold` for the one bulk shape — so no correction holds a raw `household_id`
 * either, and ADR 0006's capability rule holds in the scripts too.
 *
 * **THREE sites deliberately do NOT use it** (TEN-2b removed the fourth — see below), each
 * documented where it lives:
 *
 * 1. `reportScopeMiss`'s existence-only probe (`apps/web/lib/dal/household.ts`) — how the miss path
 *    tells `cross_household` from `unknown_resource`. Returns `void`, so it cannot be copied into
 *    something that returns data.
 * 2. `getActivityTypeByKey` and 3. `getMetricDefinition` (`apps/web/lib/dal/catalog.ts`) — genuinely
 *    global reference reads. ⚠️ **It is these two `cache()`d readers that reach `db`, not the
 *    `getActivityTypeIdByKey` / `assertMetricKeyExists` wrappers** this list named before 1d: those
 *    delegate and build no query, so an allowlist keyed on them would have exempted the wrong
 *    symbols. `scoped.test.ts` finds the real ones by construction.
 * ✅ **The fourth is GONE as of TEN-2b, and that is the whole point of the arc.**
 * `findOrCreateMovementId` was listed here as a WRITE that could not be scoped because `movements`
 * had nothing to scope by. It now takes a `HouseholdScope` and resolves **global-first** through the
 * `movements` helpers at the foot of this file, so `scoped.test.ts`'s dead-entry assertion forced its
 * allowlist entry out rather than letting it stand as coverage nobody re-earned.
 * ⚠️ **One residual survives TEN-2c, and it is not an allowlist entry:** `0017` dropped
 * `movements_slug_unique`, so the resolver's `23505` fallback is now unreachable (it survives one more
 * PR for the deploy race — `TEN-2d`) and the **denial** window is closed. What is left is the **pre-2b** rows still at `household_id IS NULL`, which global-first serves to every household — closing at **`TEN-2c-1`** (the split backfill). `0017` only stops it growing, via `movements_global_row_has_pattern`.
 * `db:verify` → "the catalog verdict".
 *
 * A NEW read or write that wants to be none of these is a design question, not an edit: use this
 * helper. All three are enforced as allowlists with a reason each — `apps/web/lib/dal/scoped.test.ts`
 * — not as this prose.
 *
 * ⚠️ **`profiles.household_id` is typed NULLABLE in drizzle and is NOT NULL in the database.**
 * `0001_loose_barracuda.sql` adds `profiles_household_id_not_null` as `CHECK … NOT VALID` and then
 * `VALIDATE`s it, so no orphan profile can exist — `schema.ts` keeps the column nullable only
 * because the backfill needed it to be. **Do not conclude from the drizzle type that orphans are
 * possible and add an `OR household_id IS NULL` escape**: that would be a hole in the one security
 * predicate this seam exists to create. Tightening the drizzle type has its own backlog row (the
 * plan's R9); `SET NOT NULL` is catalog-only when a validated CHECK already exists (PG ≥ 12).
 */

/**
 * THE household conjunct for `profiles` — and, with the `movements` helpers at the foot of this
 * file, one of the handful of reads of `scope.householdId` in the **one module** allowed any.
 *
 * ⚠️ TEN-2b made that distinction matter: it is "exactly one MODULE", never "exactly one function".
 * `packages/db/src/scope.test.ts` asserts the module, which is what ADR 0006 actually needs.
 *
 * ADR 0006's forward-compatibility requirement 1 is that the scope stay a **capability**, never a
 * naked tenant id. That survives a refactor only if unwrapping it happens in exactly one place: a
 * call site that destructures `scope.householdId` to build its own `eq()` has turned the capability
 * back into a number, and COACH-1's _"not mine, but shared with me"_ would then have to widen every
 * such site instead of this one function. `packages/db/src/scope.test.ts` pins it.
 */
export function inHousehold(scope: HouseholdScope) {
  return eq(schema.profiles.householdId, scope.householdId);
}

/**
 * The owner conjunct — **the scope's own `role`, bound as a parameter** (`PROF-1 b-s`).
 *
 * 🔴 **READ THIS BEFORE BUILDING ON IT: it consults no table.** The emitted SQL is `$1 = $2` with
 * two bind parameters — `['member', 'owner']` for a non-owner scope. There is no column and no
 * `household_members` in it; the database does not re-check membership, and this is **not** a
 * second, independent check. The ONLY authority is `membershipHousehold`'s single live-row read
 * (`queries/household-membership.ts`), which is where a reviewer must look.
 *
 * ⚠️ This docblock said "`household_members.role = 'owner'`, as SQL" and called itself "the
 * database-side half … the half that survives a forgery" — through four other documents as well.
 * It was wrong in a way that mattered: the next author would have under-reviewed the resolver,
 * believing a row count was backstopping it. A probe settled it
 * (`new PgDialect().sqlToQuery(isOwnerOf(forged))` → `$1 = $2`), not an argument.
 *
 * **What it genuinely buys, which is narrower and still worth the line:**
 *
 * 1. **A LOST NARROWING FAILS CLOSED, AND AS A ROW COUNT.** A scope whose role is honestly `member`
 *    but which was cast past `ownerScope()` binds `'member' = 'owner'` → the UPDATE matches **0
 *    rows** rather than succeeding. `db:verify` can assert that; a type cannot.
 * 2. **IT PINS ITS CALLER'S SIGNATURE FROM INSIDE THE BODY.** Widening `archiveProfile(exec, scope:
 *    HouseholdScope, …)` fails to compile *at the `isOwnerOf(scope)` call*, which the signature
 *    alone does not give you.
 * 3. **Mutation patch `14` makes its removal a RED gate** instead of a line nobody missed.
 *
 * ⚠️ **What it does NOT stop:** a forgery that *writes the role* —
 * `{ ...scope, role: 'owner' } as OwnerScope` — passes this and the brand both, and the database
 * cannot tell it from an honest owner. Closing that needs the **principal** on the scope and a real
 * `EXISTS (SELECT 1 FROM household_members WHERE household_id = profiles.household_id AND … AND
 * role = 'owner' AND deleted_at IS NULL)`. The scope carries no principal today, which is deliberate
 * (plan § Role authority) and the right upgrade path at `INVITE-1`, when demotion becomes a live
 * operation. Do not pretend this line already does it.
 *
 * ⚠️ **It takes an `OwnerScope`, so it cannot be called with an unnarrowed scope** — the parameter
 * type is that check, exactly as `isLiveProfile`'s required positional `HouseholdScope` is. Reading
 * `scope.role` here rather than in a caller keeps the authority decision in one of the two modules
 * `src/scope.test.ts` names with a reason.
 *
 * **Ships dark at b-s.** `PROF-1 b`'s `archiveProfile` is its first caller.
 */
export function isOwnerOf(scope: OwnerScope) {
  return sql`${scope.role} = ${HOUSEHOLD_ROLE.owner}`;
}

/**
 * **The profile named by `public_id`, inside `scope`, live or hidden** (`PRIV-3` PR 3-i). The
 * erasure core resolves an athlete with it: a hidden athlete is still erased, and another household's
 * athlete is not found. {@link isLiveProfile} is this plus `deleted_at IS NULL`, so the household
 * conjunct is written once for both. 🔴 **Erasure only**: the app resolves a profile with
 * `isLiveProfile`; `apps/web/test/program-imports.test.ts` (`OVERRIDES`) keeps it out of `apps/web`.
 */
export function athleteInHousehold(profilePublicId: string, scope: HouseholdScope) {
  return and(eq(schema.profiles.publicId, profilePublicId), inHousehold(scope));
}

/** THE live-profile predicate, household-scoped. One definition; no call site can scope weaker. */
export function isLiveProfile(profilePublicId: string, scope: HouseholdScope) {
  return and(athleteInHousehold(profilePublicId, scope), isNull(schema.profiles.deletedAt));
}

/**
 * The athlete, locked for a write that **counts before it writes** (`MAX_DAY_EXTRAS`): Add an extra and
 * its Undo (`openProfileExclusive`), and Restore all (`restoreClear`). `FOR NO KEY UPDATE`, so two of
 * them for one athlete run one after the other: under the row writes' `FOR SHARE` both would read the
 * same count and both would write. `undefined`: no such athlete in the scope, and nothing locked.
 *
 * ⚠️ Call it FIRST in the transaction: before any entry lock (profile before entries, the erasure's
 * order), and never after `FOR SHARE` on the same row (two writers raising that lock would deadlock).
 * `lock_timeout` is set here, once for all three. `db:verify` pins both.
 */
export async function lockProfileExclusive(
  exec: Executor,
  args: { scope: HouseholdScope; profilePublicId: string },
): Promise<{ id: number; archivedAt: Date | null } | undefined> {
  await setLocalLockTimeout(exec);
  const [profile] = await exec
    .select({ id: schema.profiles.id, archivedAt: schema.profiles.archivedAt })
    .from(schema.profiles)
    .where(isLiveProfile(args.profilePublicId, args.scope))
    .limit(1)
    .for('no key update');
  return profile;
}

/**
 * Internal ids of the LIVE entries owned by the profile named by `public_id`, **inside `scope`**.
 *
 * Drizzle's `update()` cannot JOIN and `sql.raw` is banned (AGENTS.md), so every guarded UPDATE
 * proves parent ownership by riding this as `inArray(<fk>, ownedEntryIds(exec, id, scope))`. Taking
 * the PUBLIC id — never an internal one from the request — is the seam itself; the scope is its
 * second half, and it reaches both amends plus the amend re-read without any of those writers
 * building a predicate of its own.
 */
export function ownedEntryIds(exec: Executor, profilePublicId: string, scope: HouseholdScope) {
  return exec
    .select({ id: schema.entries.id })
    .from(schema.entries)
    .innerJoin(schema.profiles, eq(schema.entries.profileId, schema.profiles.id))
    .where(and(isLiveProfile(profilePublicId, scope), isNull(schema.entries.deletedAt)));
}

/**
 * ## TEN-2b — `movements`' two namespaces, and the one insert that owns a row
 *
 * `movements` is the only table with **two** namespaces rather than one tenancy seam
 * ([TEN-2a's plan](../../../../docs/plans/ten-2a-household-movements.md)):
 * `household_id IS NULL` is a **value** — reference data owned by no household, the 35 curated seed
 * rows — and `household_id = <scope>` is one household's own free text. So it needs a namespace
 * predicate pair as well as a household conjunct, and the five helpers below are not
 * interchangeable with `inHousehold` / `isLiveProfile` above.
 *
 * **Naming convention, stated so a third table does not invent a third one:** an **unprefixed**
 * helper (`inHousehold`, `isLiveProfile`) is the `profiles` tenancy seam, which every other table
 * reaches *through*. A helper for a table that carries its own `household_id` is **prefixed**
 * (`movementInHousehold`). `movements` is the first; it should not be the pattern's only example.
 *
 * **Why these two live HERE rather than beside the resolver:** `movementInHousehold` and
 * `insertMovementOwnedBy` read `scope.householdId`, and `packages/db/src/scope.test.ts` asserts that
 * exactly one **module** does. The two namespace predicates do not read the scope at all; they live
 * here because they have two consumers each (this file's own rule: *"extracted with two consumers,
 * not speculatively"*) — the resolver's lookups plus `seed.ts`' arbiter and `seedProgram`.
 */

/** `movements.household_id IS NULL` — the GLOBAL reference namespace, owned by no household. */
export function movementIsGlobal() {
  return isNull(schema.movements.householdId);
}

/**
 * `household_id IS NULL AND modality IS NOT NULL`: a **library** row (`CAT-3` spec rule 2), written
 * only by the catalog seed (`seedCatalog`). Not a slug test: the 35 legacy global rows have no
 * `modality`, and a slug cannot tell the two apart once they share one. The one predicate the seed,
 * the option read (P11-ii) and the proofs use.
 */
export function movementIsCatalog() {
  return and(movementIsGlobal(), isNotNull(schema.movements.modality));
}

/** `movements.household_id IS NOT NULL` — any household's own namespace. */
export function movementIsOwned() {
  return isNotNull(schema.movements.householdId);
}

/** `movements.household_id = <scope>` — THIS household's namespace. */
export function movementInHousehold(scope: HouseholdScope) {
  return eq(schema.movements.householdId, scope.householdId);
}

/**
 * 🔴 **THE movement-availability predicate: live ∧ (global ∨ this household's own).** The composite,
 * not the leaves — "may this household use this movement at all".
 *
 * **Composed once, here, for exactly the reason `isLiveProfile` is** (see that function): every call
 * site must answer **identically** or one of them scopes weaker. Its first pair, PICK-1's pre-check
 * outside the transaction and the legacy writer's re-check inside it, were deleted by LEGACY-1; the
 * live users are the in-transaction re-checks of `saveWorkout`, `day/row-steps.ts` and `newItem`,
 * and the day-plan read.
 *
 * ⚠️ **The cost of hand-composing it at each site was concrete, not theoretical.** PICK-1 PR 2
 * drafted it that way first, and `36-availability-ignores-household.patch`'s first version widened
 * only the **resolver's** copy — so nothing in the repo could have caught the **in-transaction**
 * copy being widened instead, which is the dangerous direction, since the pre-check is the one a
 * reader assumes is sufficient. Pointed at this helper, that widening reaches **every** call site
 * from one edit. (`db:verify` is fail-fast, so mutation 36 reddens `FAM-1 6a-ii: saving another
 * household's item is not_found` first; the property that matters is that no in-transaction copy
 * can be widened alone.)
 *
 * ⚠️ **Sharing the expression does not collapse the defence into one.** What makes the re-check a
 * seam is *when* it runs — inside the transaction the rollback protects, after the profile resolve.
 * A TOCTOU window is closed by timing, never by duplication.
 *
 * It reads no `scope.householdId` itself (it delegates to {@link movementInHousehold}), so it adds
 * nothing to `packages/db/src/scope.test.ts`'s one-module rule.
 *
 * ⚠️ `findOrCreateMovement`'s own slug lookups deliberately do NOT use this: they query the two
 * namespaces **separately and in order**, because global-first is a resolution ORDER and not a
 * membership test — collapsing them into one `or(...)` would let a household row win a slug a
 * curated row holds, which is the hazard that function exists to prevent.
 */
export function movementIsAvailableTo(scope: HouseholdScope) {
  return and(
    isNull(schema.movements.deletedAt),
    or(movementIsGlobal(), movementInHousehold(scope)),
  );
}

/**
 * `program_blocks.household_id = <scope>` — THIS household's blocks (`PROF-1` a-g).
 *
 * The second **prefixed** helper, per the convention above: `program_blocks` carries its own
 * `household_id`, so it gets a prefix rather than reaching through `profiles`. It reads
 * `scope.householdId`, which is why it belongs in this module — `scope.test.ts` asserts exactly one
 * module does.
 *
 * Its consumers: `liveTemplateBlockIn` below and the template-block helpers. (`householdHasProgram`
 * was one until FAM-1 12f deleted it with its last caller.)
 */
export function programBlockInHousehold(scope: HouseholdScope) {
  return eq(schema.programBlocks.householdId, scope.householdId);
}

/**
 * `households.id = <scope>` — THE household row itself (`PRIV-3`). Here because it unwraps
 * `scope.householdId`, which only this module may do. Its consumers: the erasure graph
 * (`src/erasure/graph.ts`); the advisory locks that key on the row's `id` alone: `newItem`'s
 * (`lockHouseholdItems`, C35), so the household's own items are counted one add at a time, and
 * `copyStarter`'s (`lockHouseholdStarter`, spec K11), so a household's starter is copied once; and
 * the group's name (`GROUP-1`), read by `householdName` (`queries/household-name.ts`).
 * **One writer writes a household row through it:** `renameHousehold` (`writers/household.ts`), with
 * `isOwnerOf` beside it, so only the group's admin changes its name. Names are not unique across
 * groups, so this conjunct, not the `name = seenName` beside it, is what keeps the write in the
 * caller's own row; `db:verify` proves it with two groups of the same name.
 */
export function householdRowIs(scope: HouseholdScope) {
  return eq(schema.households.id, scope.householdId);
}

/**
 * `household_members.household_id = <scope>` — every membership of this household, hidden ones
 * included (`PRIV-3`). Prefixed per the convention above: the table carries its own
 * `household_id`. Its one consumer is the erasure graph; `membershipHousehold` resolves a principal
 * by Clerk id and never needs it.
 */
export function householdMemberInHousehold(scope: HouseholdScope) {
  return eq(schema.householdMembers.householdId, scope.householdId);
}

/**
 * `admissions.household_id = <scope>` — every admission that names this household: a used one (the
 * household it set up) and a join one (Beta 1 G1 chunk 1 (d)). Prefixed per the convention above.
 * Its one consumer is the erasure graph. ⚠️ An unused CREATE admission has `household_id` NULL, so
 * it matches no household: only the admit correction's purge removes it (spec K13).
 */
export function admissionInHousehold(scope: HouseholdScope) {
  return eq(schema.admissions.householdId, scope.householdId);
}

/**
 * Whether the adult ticked the 13+ statement themselves, or an operator's script bound them (Beta 1
 * 13+ PR 5). One discriminant, so a caller can name one case and never both.
 */
export type MemberStatement =
  { kind: 'ticked'; version: AudienceStatementVersion } | { kind: 'byHand' };

/**
 * AUTH-1 1b — bind a Clerk account to a household. **Ships dark: nothing reads the row until 1c.**
 *
 * 🔴 **This lives HERE, not in the `writers/household-members.ts` the plan proposed.** A scoped
 * insert must unwrap `scope.householdId`, and `scope.test.ts:56` pins `UNWRAPS_SCOPE` to **this one
 * module** — a new writer module would have forced that allowlist to grow, widening the exception the
 * guard exists to police. `insertMovementOwnedBy` directly below is the same shape for the same
 * reason, and this module already states it: *"Keeping the number inside this module means the
 * capability rule still has a gate behind it."*
 *
 * The caller passes a `HouseholdScope`, so the correction never holds a raw `household_id` — which is
 * ADR 0006's capability rule holding in the scripts too.
 *
 * ⚠️ **No `onConflictDoNothing`.** `uq_household_members_clerk_user` is a real constraint and a
 * collision here is an OPERATOR ERROR, not a replay: the same Clerk id already belongs to a
 * household. The correction reads first and refuses with a message naming the runbook; swallowing the
 * conflict would turn "already claimed by someone else" into a silent no-op, which is the exact
 * failure the read-then-branch guard was designed to prevent.
 *
 * ## The 13+ statement
 *
 * `statement` is required, so every caller says which case it is. `ticked` writes the version and the
 * time by the database's clock, in this one insert; `byHand` leaves both NULL, a visible "nobody
 * ticked". A version that is not the current one throws: the writer refuses it before this point, so
 * reaching here with one is a programmer error. The values are named one by one, never spread from
 * `row`: a wider object could carry the statement's columns past the argument. Nothing is returned.
 */
export async function insertHouseholdMember(
  exec: Executor,
  scope: HouseholdScope,
  row: { publicId: string; clerkUserId: string; role: HouseholdRole },
  statement: MemberStatement,
): Promise<void> {
  if (statement.kind === 'ticked' && !isCurrentAudienceStatement(statement.version)) {
    throw new Error('insertHouseholdMember: the 13+ statement version is not the current one');
  }
  await exec.insert(schema.householdMembers).values({
    publicId: row.publicId,
    clerkUserId: row.clerkUserId,
    role: row.role,
    householdId: scope.householdId,
    ...(statement.kind === 'ticked'
      ? { audienceStatementVersion: statement.version, audienceStatementAt: sql`now()` }
      : {}),
  });
}

/**
 * Insert a movement **owned by `scope`**, arbitrated by `uq_movements_household_slug`.
 *
 * ⚠️ **This performs the insert rather than returning the owner value, and that is the point.** A
 * `movementOwnerValues(scope)` helper returning `{ householdId }` would hand every caller the naked
 * tenant id via `.householdId` — without matching `scope.test.ts`'s `/[Ss]cope\.householdId/` regex,
 * so the guard behind ADR 0006 forward-1 would silently stop covering the one new way to defeat it.
 * Keeping the number inside this module means the capability rule still has a gate behind it.
 *
 * The `where:` predicate **repeats the partial index's own predicate, literally** — it must, or
 * Postgres cannot infer a partial index as the arbiter and the statement fails `42P10`
 * ([lessons.md](../../../../docs/lessons.md)). ⚠️ It goes in **`where:`**, never `targetWhere:`:
 * `onConflictDoNothing` reads `config.where` and **silently drops** `targetWhere`.
 */
export async function insertMovementOwnedBy(
  exec: Executor,
  scope: HouseholdScope,
  // `trackingType` absent → the column default (FAM-1 step 3; `findOrCreateTypedMovement`).
  row: {
    publicId: string;
    slug: string;
    name: string;
    isBodyweight: boolean;
    trackingType?: TrackingType;
  },
): Promise<void> {
  await exec
    .insert(schema.movements)
    .values({ ...row, householdId: scope.householdId })
    .onConflictDoNothing({
      target: [schema.movements.householdId, schema.movements.slug],
      where: movementIsOwned(),
    });
}

/**
 * Find a profile in `scope` by its device-generated `client_id` (PROF-1 a-1).
 *
 * 🔴 **THIS IS THE ENTIRE CROSS-HOUSEHOLD BOUNDARY FOR `createProfile`, and it is one function on
 * purpose.** `uq_profiles_client_id` is **global and non-partial** (`schema.ts`; migration `0020`'s
 * header calls that "the decision this file exists to carry"), so a caller-chosen key **will**
 * collide across households by design. `createProfile` reads through here twice — once before the
 * insert and once after it — and `inHousehold` is what stops the second household being handed the
 * first one's row.
 *
 * ⚠️ **What a lost conjunct costs, stated because the plan's proof was blind to it.** Without
 * `inHousehold`, household B replaying A's key gets back **A's `public_id`**, and the action then
 * redirects B to `/p/<A's public_id>` — a cross-household identifier in the other household's URL
 * bar. B gains no row, so a proof that only counts rows stays GREEN. `db:verify` therefore asserts
 * the **returned value**, and mutation patch `20` removes this conjunct.
 *
 * 🔴 **The plan asked for TWO patches, one per read; one read makes that unnecessary — and is
 * stronger.** The two steps share this predicate, so there is no way to scope one call and forget the
 * other. Two copies would have been the duplication the maintainer's N4 rule names, and the second
 * patch would have proved only that the copies were still identical.
 *
 * `deleted_at IS NULL` rides along because a soft-deleted row must not be revived by a replay: the
 * key is spent (the index is non-partial), so the honest answer is `refused`, not resurrection.
 */
export async function profileByClientId(
  exec: Executor,
  scope: HouseholdScope,
  clientId: string,
): Promise<{ publicId: string } | null> {
  const rows = await exec
    .select({ publicId: schema.profiles.publicId })
    .from(schema.profiles)
    .where(
      and(
        eq(schema.profiles.clientId, clientId),
        isNull(schema.profiles.deletedAt),
        inHousehold(scope),
      ),
    )
    .limit(1);

  return rows[0] ?? null;
}

/**
 * How many athletes `scope` currently holds (PROF-1 a-1) — the quota's read half.
 *
 * ⚠️ **Archived rows COUNT.** Archive hides an athlete; it does not free their slot, and treating it
 * as a delete would make the cap bypassable by archiving in a loop. Soft-deleted rows do not count:
 * `deleted_at` is the real removal, and nothing in the app sets it on a profile yet.
 */
export async function countProfilesIn(exec: Executor, scope: HouseholdScope): Promise<number> {
  const rows = await exec
    .select({ id: schema.profiles.id })
    .from(schema.profiles)
    .where(and(isNull(schema.profiles.deletedAt), inHousehold(scope)));

  return rows.length;
}

/**
 * What a duplicate-name lookup hands back: the PUBLIC id (never an internal one), the STORED
 * spelling — so a warning cannot relabel the athlete it found — the kind, and whether the match is
 * archived, which is what decides between "Open" and "Restore".
 *
 * 🔴 **Defined ONCE, here, beside the query that produces it.** It was hand-typed in three places —
 * this function's return, `profile.ts`'s `NameMatch`, and the app's action envelope — and the three
 * could drift in silence: structural assignment from a variable tolerates extra properties, so a
 * field added to one flows through `created.match` into the envelope with no compile error.
 */
export type NameMatch = {
  publicId: string;
  name: string;
  kind: ProfileKind;
  archived: boolean;
};

/**
 * Find a household athlete whose name FOLDS equal to `folded` (PROF-1 a-1d) — the duplicate warning's
 * one read.
 *
 * Matches **live and archived**, never soft-deleted: an archived `Zoë` must still warn, because
 * "add them again" is the wrong answer when Restore is the right one. A soft-deleted row is gone.
 *
 * 🔴 **The fold is compared in JS, here, and NOT in SQL.** `foldName` is NFKD + `\p{M}` + `\p{Cf}`
 * stripping; Postgres has no equivalent, so `lower(name) = $1` would be a SECOND, weaker folding rule
 * living in the query while the real one lives in `@mat-plan/shared`. A household holds at most
 * `MAX_HOUSEHOLD_ATHLETES` rows behind an equality on `household_id`, so reading them and folding in
 * memory costs nothing and keeps one definition.
 *
 * 🔴 **`excludeClientId` is NULL-SAFE, and that is not a style choice.** `profiles.client_id` is
 * **nullable** (`schema.ts`), migration `0020` backfilled nothing, and the seed writes no key — so
 * `client_id <> $1` is **NULL** for every pre-a-1w athlete and Postgres drops those rows. Written the
 * natural way this function would have been blind to exactly the athletes every existing household
 * already has, while every fixture built through `createProfile` (which always sets a key) passed.
 * The exclusion is applied in JS for the same reason the fold is, and `db:mutations` patch `29`
 * reverts it to the broken form.
 *
 * **Live beats archived** when both match: a live `Zoe` and an archived `Zoë` are both hits, and an
 * unspecified pick would offer Restore for somebody who is already on the picker.
 *
 * ⚠️ **One row, and it is advisory.** `createProfile` turns this into a *warning*, never a refusal —
 * see its docblock for what this feature does not promise.
 */
export async function findNameMatch(
  exec: Executor,
  scope: HouseholdScope,
  folded: string,
  // `excludeProfileId` belongs to `a-1d-ren` and arrives WITH its caller — an unused parameter
  // is a promise nothing keeps, and nothing can test.
  options: { excludeClientId?: string } = {},
): Promise<NameMatch | null> {
  const rows = await exec
    .select({
      publicId: schema.profiles.publicId,
      name: schema.profiles.name,
      kind: schema.profiles.kind,
      clientId: schema.profiles.clientId,
      archivedAt: schema.profiles.archivedAt,
    })
    .from(schema.profiles)
    .where(and(isNull(schema.profiles.deletedAt), inHousehold(scope)))
    // ⚠️ **Ordered, because "live beats archived" is only half the rule.** Two live cousins both
    // named Ada is the designed case, so without a stable order the third Ada is warned about an
    // ARBITRARY one — and "Open Ada" could point at a different cousin between submits, since heap
    // order moves after any UPDATE (archive and rename both rewrite rows). Oldest first.
    .orderBy(asc(schema.profiles.id));

  // `client_id` is a Postgres `uuid`, read back lower-case, while a caller's id is only as lower-case as
  // its schema made it (`addAthleteSchema` keeps case). Compare in one case, or a crafted upper-case
  // id is not excluded from its own row. Defence in depth: through `createProfile` the SQL replay
  // lookup already ignores case and returns first.
  const exclude = options.excludeClientId?.toLowerCase();
  const matches = rows.filter(
    (r) =>
      foldName(r.name) === folded &&
      // `!=` on purpose: a NULL `client_id` must NOT be excluded. See the docblock.
      (exclude === undefined || r.clientId !== exclude),
  );
  if (matches.length === 0) return null;

  const live = matches.find((r) => r.archivedAt === null);
  const chosen = live ?? matches[0]!;
  return {
    publicId: chosen.publicId,
    name: chosen.name,
    kind: chosen.kind as ProfileKind,
    archived: chosen.archivedAt !== null,
  };
}

/**
 * Insert a profile **owned by `scope`** (PROF-1 a-1), arbitrated by `uq_profiles_client_id`.
 *
 * The `insertMovementOwnedBy` shape, for the reason that function gives: it performs the insert so
 * `scope.householdId` never leaves this module, which is what keeps `scope.test.ts`'s `UNWRAPS_SCOPE`
 * allowlist meaningful.
 *
 * ⚠️ **No `where:` on the conflict target, unlike the movement precedent.** That one repeats a
 * PARTIAL index's predicate because Postgres cannot otherwise infer it as the arbiter.
 * `uq_profiles_client_id` is non-partial, so a `where` here would be noise that reads as meaningful.
 *
 * 🔴 **The target is NAMED.** A bare `onConflictDoNothing()` swallows **every** unique violation —
 * `profiles_public_id_unique` included — turning an unrelated failure into a silent no-op that the
 * re-select reports as `refused` and a parent reads as "couldn't add this athlete".
 *
 * 🔴 **`public_id` is minted HERE, never supplied.** Taking it from the caller would let a crafted
 * body choose an athlete's URL; minting inside the one module that already owns the tenant id keeps
 * both server-side facts in one place.
 */
export async function insertProfileOwnedBy(
  exec: Executor,
  scope: HouseholdScope,
  row: { name: string; kind: ProfileKind; clientId: string },
): Promise<void> {
  await exec
    .insert(schema.profiles)
    // 🔴 **The three columns are ENUMERATED, never spread.** `{ ...row, … }` is safe only by two
    // accidents: `addAthleteSchema` is a non-strict `z.object` (so unknown keys are stripped) and the
    // two server-owned columns sit AFTER the spread (so a smuggled one is overwritten). Reverse that
    // order, or widen `AddAthleteInput` — which `a-1d` plans to — and a column-named key such as
    // `pinHash`, `birthdate`, `deletedAt` or `routineConfig` rides straight into the row.
    // SECURITY.md → Input: whitelist mutable fields, no mass assignment.
    .values({
      name: row.name,
      kind: row.kind,
      clientId: row.clientId,
      publicId: newId(),
      householdId: scope.householdId,
    })
    .onConflictDoNothing({ target: schema.profiles.clientId });
}

// ── FAM-1 step 4a-i: template blocks and their workouts ─────────────────────────────────────────────
//
// The two insert helpers lane P's program writers (steps 6a–6c) call. They live HERE because this is
// the only module that may unwrap `scope.householdId` (`src/scope.test.ts` → `UNWRAPS_SCOPE`); the
// writers themselves never hold the tenant id. Lane P's writers and the `db:verify` scripts
// (`packages/db/scripts/verify/`) call them; `apps/web` imports neither (their empty `ALLOWED_IN`
// rows, `apps/web/test/program-imports.test.ts`).

/**
 * 🔴 **THE legacy-block predicate: `program_blocks.kind = 'legacy'`** (FAM-1 5b; ADR 0007 A2 §1). The
 * seed's day-role block, read by the newest-block reads (`queries/program-day.ts`) and the only kind
 * the seed adopts on its re-select (`seed.ts`). Named once so the reads and the seed cannot drift.
 */
export function programBlockIsLegacy() {
  return eq(schema.programBlocks.kind, PROGRAM_BLOCK_KIND.legacy);
}

/**
 * **A template block of this household, live or hidden**: `programBlockInHousehold` ∧
 * `kind = template`. The scope half of {@link liveTemplateBlockIn}, for a reader that must tell a
 * hidden block from a foreign one (FAM-1 11b's `rowWorkout`): it puts the scope in the WHERE and reads
 * liveness off the row, so a hidden block of ANOTHER household answers as missing, never as hidden
 * (an existence oracle otherwise). Mutations 46 and 47 drop its two conjuncts.
 */
export function templateBlockIn(scope: HouseholdScope) {
  return and(
    programBlockInHousehold(scope),
    eq(schema.programBlocks.kind, PROGRAM_BLOCK_KIND.template),
  );
}

/**
 * 🔴 **THE template-block predicate: this household's ∧ `kind = template` ∧ live.** The only blocks
 * that own workouts (ADR 0007 A2 §2). Exported so lane P's writers (rename, save-workout, save-week,
 * copy, put-on), which arrive by `programPublicId`, apply the SAME rule instead of re-typing three
 * conjuncts; composed from {@link templateBlockIn} (FAM-1 11b) so the household and kind conjuncts
 * are written once. Mutations 46–48 drop each conjunct.
 */
export function liveTemplateBlockIn(scope: HouseholdScope) {
  return and(templateBlockIn(scope), isNull(schema.programBlocks.deletedAt));
}

/**
 * **The block is in the same household as this profile**: `program_blocks.household_id` equals the
 * profile's `household_id`, column to column (FAM-1 11b; runbook pre-flight (f)).
 *
 * 🔴 **Why a second household conjunct beside the scope's.** {@link templateBlockIn} ties the block to
 * the SCOPE, and `isLiveProfile` ties the profile to the scope. Together they put both in one
 * household only while a scope IS one household (ADR 0006; `ID-1` items 2 and 3). This ties the
 * block to the profile directly, so a session can never name another family's workout whatever a
 * scope later widens to. It reads no scope, so it adds nothing to `scope.test.ts`'s one-module rule.
 *
 * Consumers: through {@link athleteTemplateBlockIn} and {@link liveAthleteTemplateBlockIn} only —
 * the row writer's workout lookup (`rowWorkout`), the day resolver's scoped workout and prescription
 * and its assignment read (`queries/day/`), and, at 11c, the amend. `verify/day.ts` 4d proves it apart
 * from the scope conjunct; mutation 111 drops it.
 */
export function programBlockOfProfile(profileId: number) {
  return sql`${schema.programBlocks.householdId} = (select ${schema.profiles.householdId} from ${schema.profiles} where ${schema.profiles.id} = ${profileId})`;
}

/**
 * 🔴 **A template block this athlete may reach**: {@link templateBlockIn} (the scope's, `kind =
 * template`) ∧ {@link programBlockOfProfile} (the athlete's own household). Live or hidden: for a
 * reader that must tell a hidden block from a foreign one (`rowWorkout`; the day resolver's logged
 * branch, FAM-1 12a E1). One spelling, so no reader gates by one conjunct and forgets the other.
 */
export function athleteTemplateBlockIn(scope: HouseholdScope, profileId: number) {
  return and(templateBlockIn(scope), programBlockOfProfile(profileId));
}

/**
 * {@link athleteTemplateBlockIn} ∧ live: what an athlete can be ON (the day resolver's assignment
 * read, FAM-1 12a E1's live anchor).
 */
export function liveAthleteTemplateBlockIn(scope: HouseholdScope, profileId: number) {
  return and(athleteTemplateBlockIn(scope, profileId), isNull(schema.programBlocks.deletedAt));
}

/**
 * **A workout is live**: it and its block are not hidden. For a read joining `workouts` to its
 * `program_blocks` unaliased; one expression for the row writer (`rowWorkout`, `program_changed`)
 * and the day resolver's scoped workout.
 */
export function workoutIsLive() {
  return sql<boolean>`(${schema.workouts.deletedAt} is null and ${schema.programBlocks.deletedAt} is null)`;
}

/**
 * Insert a TEMPLATE block **owned by `scope`**, arbitrated by `uq_program_blocks_household_client_id`
 * (FAM-1 4a-i; ADR 0007 A2 §1, §5). The `insertProfileOwnedBy` shape: the insert returns nothing, and
 * the caller re-reads with {@link programBlockByClientId}, which answers a replay with the first row.
 *
 * - **`kind` is set to `template` EXPLICITLY** (A2 §1: never by default; the default is `legacy`,
 *   which only the seed writes). `program_blocks_template_client_id_check` refuses a template block
 *   without a `client_id`.
 * - `public_id` is minted here, and the columns are enumerated, never spread (no mass assignment).
 * - The conflict target is NAMED and non-partial, so no `where:`. A slug collision
 *   (`PROGRAM_BLOCK_SLUG_UNIQUE_INDEX`) is NOT swallowed HERE: the caller picks a free slug first (D9's
 *   `-2`, `-3` suffix), and a 23505 on it means another save took that slug in between. Lane P's
 *   program writers catch exactly that race by the const and pick again; any other caller sees it as
 *   the error it is.
 */
export async function insertProgramBlockOwnedBy(
  exec: Executor,
  scope: HouseholdScope,
  row: {
    clientId: string;
    slug: string;
    name: string;
    notes: string | null;
    /** Set only by `copyStarter`: the starter this block is the household's copy of (spec K11). */
    starterSlug?: StarterSlug;
  },
): Promise<void> {
  await exec
    .insert(schema.programBlocks)
    .values({
      publicId: newId(),
      householdId: scope.householdId,
      kind: PROGRAM_BLOCK_KIND.template,
      clientId: row.clientId,
      slug: row.slug,
      name: row.name,
      notes: row.notes,
      starterSlug: row.starterSlug ?? null,
    })
    .onConflictDoNothing({
      target: [schema.programBlocks.householdId, schema.programBlocks.clientId],
    });
}

/** This household's block holding `clientId`, hidden or not (a hidden block still owns its id), or `null`. */
export async function programBlockByClientId(
  exec: Executor,
  scope: HouseholdScope,
  clientId: string,
): Promise<{
  id: number;
  publicId: string;
  kind: ProgramBlockKind;
  deleted: boolean;
  /** The starter this block is a copy of, or `null` for any other program. */
  starterSlug: string | null;
} | null> {
  const [row] = await exec
    .select({
      id: schema.programBlocks.id,
      publicId: schema.programBlocks.publicId,
      kind: schema.programBlocks.kind,
      starterSlug: schema.programBlocks.starterSlug,
      deletedAt: schema.programBlocks.deletedAt,
    })
    .from(schema.programBlocks)
    .where(and(programBlockInHousehold(scope), eq(schema.programBlocks.clientId, clientId)))
    .limit(1);
  return row
    ? {
        id: row.id,
        publicId: row.publicId,
        // CHECK-pinned to PROGRAM_BLOCK_KINDS; parsing narrows it without a cast.
        kind: programBlockKindSchema.parse(row.kind),
        deleted: row.deletedAt !== null,
        starterSlug: row.starterSlug,
      }
    : null;
}

/** What `insertWorkoutOwnedBy` found or made: the row, whether THIS call created it, and whether it is hidden. */
export interface WorkoutWrite {
  id: number;
  publicId: string;
  /** `false` for a replay: the row came from an earlier call with this `client_id`, and is returned unchanged. */
  created: boolean;
  deleted: boolean;
}

/**
 * Insert a workout into a TEMPLATE block **owned by `scope`**, arbitrated by
 * `uq_workouts_block_client_id` (FAM-1 4a-i; ADR 0007 A2 §2). Returns the row, or `null` when refused.
 *
 * 🔴 **A replay is answered FIRST, before any check**: a workout this household already holds under
 * `(blockId, clientId)` is returned with `created: false`, unchanged (a replay with a different name
 * does not rename it; the caller's save-workout updates in place), and with its `deleted` flag. So a
 * replay is never mistaken for a refusal, whatever happened to its block since (AGENTS.md →
 * Idempotency). `ON CONFLICT (block_id, client_id) DO NOTHING` still covers a race between two first
 * writes, and the re-select after it returns whichever won.
 *
 * 🔴 **Refused (`null`, nothing written)** when `blockId` is not this household's live template block
 * ({@link liveTemplateBlockIn}), or when `copiedFrom` names a workout outside this household. Those
 * two rules are not in the schema (A2 §2: "writer, plus `db:verify`").
 *
 * ⚠️ **The block is read `FOR SHARE`, which only holds inside the caller's TRANSACTION**: with a bare
 * `db` handle the lock ends with the statement. A caller that later takes a STRONGER lock on the same
 * block (an UPDATE of it) must take that first, or two concurrent saves deadlock (40P01). No gate
 * proves the lock: PGlite has one connection.
 *
 * Not one `INSERT … SELECT`: drizzle 0.45's insert builder lists the identity column in a `SELECT`
 * insert, which Postgres refuses (428C9), and this module writes no raw SQL.
 */
export async function insertWorkoutOwnedBy(
  exec: Executor,
  scope: HouseholdScope,
  row: {
    blockId: number;
    clientId: string;
    name: string;
    description: string | null;
    /** A copy's provenance (step 10b): the source workout and its program's name, frozen now. */
    copiedFrom?: { workoutId: number; programName: string };
  },
): Promise<WorkoutWrite | null> {
  const existing = async (): Promise<Omit<WorkoutWrite, 'created'> | undefined> => {
    const [w] = await exec
      .select({
        id: schema.workouts.id,
        publicId: schema.workouts.publicId,
        deletedAt: schema.workouts.deletedAt,
      })
      .from(schema.workouts)
      .innerJoin(schema.programBlocks, eq(schema.programBlocks.id, schema.workouts.blockId))
      .where(
        and(
          eq(schema.workouts.blockId, row.blockId),
          eq(schema.workouts.clientId, row.clientId),
          programBlockInHousehold(scope),
        ),
      );
    return w && { id: w.id, publicId: w.publicId, deleted: w.deletedAt !== null };
  };

  const replay = await existing();
  if (replay) return { ...replay, created: false };

  const [block] = await exec
    .select({ id: schema.programBlocks.id })
    .from(schema.programBlocks)
    .where(and(eq(schema.programBlocks.id, row.blockId), liveTemplateBlockIn(scope)))
    .for('share');
  if (!block) return null;

  if (row.copiedFrom) {
    const [source] = await exec
      .select({ id: schema.workouts.id })
      .from(schema.workouts)
      .innerJoin(schema.programBlocks, eq(schema.programBlocks.id, schema.workouts.blockId))
      .where(and(eq(schema.workouts.id, row.copiedFrom.workoutId), programBlockInHousehold(scope)));
    if (!source) return null;
  }

  const inserted = await exec
    .insert(schema.workouts)
    .values({
      publicId: newId(),
      clientId: row.clientId,
      blockId: block.id,
      name: row.name,
      description: row.description,
      copiedFromWorkoutId: row.copiedFrom?.workoutId ?? null,
      copiedFromProgramName: row.copiedFrom?.programName ?? null,
    })
    .onConflictDoNothing({ target: [schema.workouts.blockId, schema.workouts.clientId] })
    .returning({ id: schema.workouts.id });

  const saved = await existing();
  return saved ? { ...saved, created: inserted.length > 0 } : null;
}
