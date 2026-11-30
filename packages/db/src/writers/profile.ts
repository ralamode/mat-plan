import { and, eq, sql, type SQL } from 'drizzle-orm';

import { foldName, MAX_HOUSEHOLD_ATHLETES, type ProfileKind } from '@mat-plan/shared';

import { schema } from '../client';
import type { HouseholdScope, OwnerScope } from '../scope';
import {
  countProfilesIn,
  findNameMatch,
  householdRowIs,
  type NameMatch,
  insertProfileOwnedBy,
  isLiveProfile,
  isOwnerOf,
  profileByClientId,
} from './ownership';
import { setLocalLockTimeout, type Executor } from './executor';
import { ADVISORY_LOCK } from './locks';

/** What both archive writers return — the row's public id and the stored `archived_at`, or `null`. */
type ArchivedRow = { publicId: string; archivedAt: Date | null };

/**
 * The profile-identity write core (PROF-1 a-r) — one guarded `UPDATE profiles SET name`.
 *
 * ## Why this lives in `packages/db` and `updateProfileRoutine` does not
 *
 * `apps/web/lib/dal/profiles.ts` keeps `updateProfileRoutine` DAL-local on the stated ground that a
 * routine write "carries no cross-table ownership join, so there is no IDOR-load-bearing SQL to
 * single-source + prove via `db:verify`". A rename carries no join either — so the reason it is here
 * is a different one, and worth naming rather than inheriting:
 *
 * 🔴 **Rename is the first write whose own refusal is the product behaviour under test.** Acceptance
 * criterion 4 is _"if a rename names a profile outside the session's household, the system shall
 * respond as for an unknown profile and write nothing"_ — the write updating **0 rows** IS the
 * criterion, not a side effect of one. An emitted-SQL assertion proves the conjunct was appended; it
 * cannot prove which rows a real Postgres then touches. `db:verify` runs THIS function against two
 * real households, which is the only thing that can (`write-path.md` invariant 3).
 * PROF-1 b's archive and restore join it here for the same reason, which is why the module is
 * `profile.ts` and not `rename.ts`.
 *
 * ⚠️ **`updateProfileRoutine` is NOT converted in this PR** and that is deliberate: moving a shipped
 * writer is a diff with no behavioural question in it, and it would put a second concern in a PR that
 * already carries a route, an action module and a form. It is recorded as the pre-PROF-1 DAL-local
 * writer in `docs/features/write-path.md` rather than left to be rediscovered.
 */

/**
 * What `renameProfile` answers. `refused` is the one answer for unknown / soft-deleted / another
 * household (ADR 0006 → 404, never 403); `duplicate` is ADVISORY — the name is free to collide, and
 * an acknowledgement waves it through.
 */
export type RenameProfileResult =
  | { ok: true; publicId: string }
  | { ok: false; reason: 'refused' }
  | { ok: false; reason: 'duplicate'; match: NameMatch }
  /** The name changed since the form showed it; `current` is the stored name (in-household only). */
  | { ok: false; reason: 'stale'; current: string };

/**
 * The stored name of ONE live profile in `scope`, for the fold guard in `renameProfile`.
 *
 * ⚠️ **Scoped, and narrow on purpose.** It returns the name and nothing else: a caller handed a
 * fuller row would be tempted to render it. The value is folded, and since the stale-rename fix it is
 * also returned as `stale.current`, which is why its scope is leak-bearing: `db:verify` proves another
 * household gets `refused`, never a name. `scope` reaches
 * the query through `isLiveProfile`, so `scope.householdId` keeps leaving only `ownership.ts`
 * (`scope.test.ts`'s `UNWRAPS_SCOPE`).
 */
async function profileNameFor(
  exec: Executor,
  scope: HouseholdScope,
  publicId: string,
): Promise<{ name: string; publicId: string } | null> {
  const rows = await exec
    .select({ name: schema.profiles.name, publicId: schema.profiles.publicId })
    .from(schema.profiles)
    .where(isLiveProfile(publicId, scope))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Rename ONE live profile inside `scope`. Answers `RenameProfileResult`: the row's `public_id` on
 * success, `refused` when the id is unknown, soft-deleted or belongs to another household — one
 * answer for all three, which the action maps to the single `NO_ATHLETE_SAVE` envelope (ADR 0006 →
 * 404, never 403) — or `duplicate` when the new name collides, which is ADVISORY (a-1d-ren).
 *
 * `isLiveProfile(publicId, scope)` is THE ownership predicate, imported rather than rebuilt: a
 * hand-written `and(eq(publicId), isNull(deletedAt), eq(householdId))` here would be the twelfth copy
 * of the thing `writers/ownership.ts` exists to have exactly one of.
 *
 * ⚠️ **`archived_at` is deliberately NOT a conjunct.** An archived athlete can still be renamed —
 * archive is "not currently training", not a lock (`schema.ts` → `profiles.archivedAt`). Adding it
 * here would make a typo in an archived athlete's name unfixable without first restoring them.
 *
 * ⚠️ **`kind` is not a parameter**, by decision (2026-11-07): a-r renames and nothing else. A later
 * chunk that wants to set `kind` adds its own writer and owes the export-history question an answer
 * first (the plan's § Out-of-scope).
 *
 * `updated_at` is set from the DATABASE clock (`now()`), not a JS `Date`: it is a server-side audit
 * column, and the LWW rule that compares a CLIENT-supplied `updated_at` is `/api/sync`'s at v1.5, a
 * different question (the `updateBodyweightEntryById` note makes the same distinction).
 */
export async function renameProfile(
  exec: Executor,
  scope: HouseholdScope,
  publicId: string,
  name: string,
  seenName: string,
  options: { acknowledgedDuplicate?: string } = {},
): Promise<RenameProfileResult> {
  // The CURRENT row, read first — the fold guard below needs the stored name, and `refused` must
  // stay distinguishable from `duplicate`. One answer for unknown / soft-deleted / other household.
  const current = await profileNameFor(exec, scope, publicId);
  // 🔴 **Stale before duplicate** (the stale-rename fix): a form showing an out-of-date name is
  // refused before the duplicate warning, so the parent is not asked to consent to a collision on
  // a rename that would not apply. Mutation 428 skips this call (`db:verify`'s stale-and-duplicate
  // case goes RED).
  const before = classifyRename(current, name, seenName);
  if (before) return before;

  // 🔴 **A rename that does not change the FOLD creates no new collision, so there is nothing to
  // warn about.** `ada` → `Ada`, `Jose` → `José`, a stray double space, or Save with nothing edited
  // all land here. Without this guard the warning fires on exactly the edit this screen exists for.
  //
  // ⚠️ **It also replaces the `excludeProfileId` this plan carried for two chunks.** Excluding SELF
  // is not enough: two live athletes sharing a name is the designed case (the add form's "Add
  // another Ada" creates it, with consent), so a casing fix on Ada #1 would be warned about Ada #2 —
  // a collision that already existed and that nobody is creating here. And the parameter is not
  // merely redundant, it is unreachable SEQUENTIALLY: with the fold unchanged this returns before
  // the lookup, and with the fold CHANGED the row's stored name folds to the OLD value and cannot
  // match the new one — which is why `findNameMatch` needs no exclusion argument.
  //
  // ⚠️ **Under CONCURRENCY the match can be self, and an earlier version of this comment claimed
  // otherwise.** Two renames of the SAME row to the same new name: the first commits, and the
  // second's lookup then finds that row — now stored under the new name, folding to the new value,
  // and self. ⚠️ **Narrowed by the stale-rename fix, not retired:** a rival that commits BEFORE the
  // pre-read is now answered `ok` by `classifyRename` (stored = name); one landing between the
  // pre-read and this lookup still self-matches. The parent is told "another athlete looks like they're already called Bea" about
  // themselves, while the save has in fact landed. The stored name is correct either way (the
  // rename is idempotent on the fold), so this is advisory copy being wrong, not corruption — and
  // `excludeProfileId` would not have helped, since the write had already happened. `createProfile`
  // states its analogous race the same way rather than claiming an absolute.
  const folded = foldName(name);
  if (folded !== foldName(current!.name) && options.acknowledgedDuplicate !== folded) {
    const match = await findNameMatch(exec, scope, folded);
    // ⚠️ **No `atCap` here, unlike `createProfile`.** A rename creates nothing, so the quota is
    // never consulted and a field that is always `false` would read as meaningful.
    if (match) return { ok: false, reason: 'duplicate', match };
  }

  // The precondition, again in the UPDATE itself: a rename committed between the pre-read and here
  // matches 0 rows (READ COMMITTED re-evaluates a blocked UPDATE's WHERE on the committed row).
  // Mutation 430 drops this conjunct (`db:verify`'s interleave rig goes RED).
  const rows = await exec
    .update(schema.profiles)
    .set({ name, updatedAt: sql`now()` })
    .where(and(isLiveProfile(publicId, scope), eq(schema.profiles.name, seenName)))
    .returning({ publicId: schema.profiles.publicId });

  const row = rows[0];
  if (row) return { ok: true, publicId: row.publicId };
  // 0 rows: the row moved under us. Classify what it holds now; "proceed" here (stored = seen ≠
  // name, an A→B→A flip around the UPDATE) answers `stale` rather than trying again.
  const after = await profileNameFor(exec, scope, publicId);
  return (
    classifyRename(after, name, seenName) ?? { ok: false, reason: 'stale', current: after!.name }
  );
}

/**
 * **The rename's answer from what the row holds**, or `null` to proceed: the one rule both the
 * pre-read and the 0-row re-read apply (the stale-rename fix; the `seenValue` idiom of
 * `updateBodyweightEntryById`, compared by VALUE for the precision trap `writers/bodyweight.ts`
 * records).
 *
 * - **No row** → `refused`: unknown, soft-deleted or another household's, one answer (ADR 0006).
 * - **Stored = the new name** → `ok` with no write: the replay of a Save that landed, or two devices
 *   choosing the same name. Mutation 429 drops this arm.
 * - **Stored ≠ the name the form showed** → `stale`, with the stored name.
 */
function classifyRename(
  row: { name: string; publicId: string } | null,
  name: string,
  seenName: string,
): RenameProfileResult | null {
  if (!row) return { ok: false, reason: 'refused' };
  if (row.name === name) return { ok: true, publicId: row.publicId };
  if (row.name !== seenName) return { ok: false, reason: 'stale', current: row.name };
  return null;
}

/**
 * The shared `archived_at` write — **it takes a PREDICATE, never a scope** (PROF-1 b).
 *
 * 🔴 **That signature is the whole point of this helper, and the plan's first draft got it wrong.**
 * It originally specified one exported `setProfileArchived(exec, scope, publicId, archived)` whose
 * `WHERE` was `isLiveProfile(publicId, scope)` alone. Read as the shared core it looked like, that is
 * an exported archive path taking a **plain** scope with **no owner conjunct** — a member archives,
 * and `isOwnerOf` ends up with no caller at all. A security lens found it in the plan before any code
 * existed.
 *
 * A helper that takes an already-built `where` cannot make that mistake: the authority decision is
 * made by the **caller's parameter type**, and by the time control reaches here the predicate is
 * sealed. The two exported writers below differ in exactly one visible way — which predicate they
 * hand in — which is what makes the authority readable at the call site instead of buried in a
 * boolean argument.
 *
 * `updated_at` comes from the DATABASE clock, as in `renameProfile`: it is a server-side audit
 * column, not a client-supplied LWW timestamp.
 */
async function writeArchivedAt(
  exec: Executor,
  where: SQL,
  archivedAt: SQL,
): Promise<ArchivedRow | null> {
  const rows = await exec
    .update(schema.profiles)
    .set({ archivedAt, updatedAt: sql`now()` })
    .where(where)
    .returning({
      publicId: schema.profiles.publicId,
      archivedAt: schema.profiles.archivedAt,
    });

  return rows[0] ?? null;
}

/**
 * Archive ONE live profile inside `scope`. **Owner authority, carried by the parameter type.**
 *
 * 🔴 **`OwnerScope`, not `HouseholdScope`, and that is the check.** A caller holding a plain scope
 * cannot reach this function without going through `ownerScope()` — forgetting the authority is a
 * COMPILE error, not a review miss. `isOwnerOf(owner)` then re-states the role inside the predicate
 * so a narrowing lost in a refactor matches **0 rows** instead of writing; see its docblock for what
 * that does and does not prove (it reads no column, and it is not a database-side check).
 *
 * Returns the row's `public_id` and the stored `archived_at`, or `null` for an id that is unknown,
 * soft-deleted, in another household **or** reached with a forged owner scope — one answer for all
 * four. ⚠️ **0 rows is therefore AMBIGUOUS between "not found" and "not owner"**, which is exactly
 * why the refusal ORDER lives in the DAL (`lib/dal/profiles.ts` → `archiveAthlete`) and not here: the
 * distinct `OWNER_ONLY_ATHLETE` message can only come from `ownerScope()` returning `null` *before*
 * this call. A second caller that skipped that resolve would get the 404-shaped answer instead, which
 * is safe but unhelpful.
 *
 * **`COALESCE(archived_at, now())` makes a replay idempotent on the DATE, not just on the row.**
 * Archiving an already-archived athlete must not move the timestamp — an offline queue flushing the
 * same tap twice, or a double tap on the gym floor, would otherwise rewrite when they stopped
 * training. The row count is 1 either way, so only the date can carry the distinction.
 *
 * ⚠️ **`archived_at` is not in `isLiveProfile`** (`ownership.ts`), so an archived athlete is still
 * reachable, renameable and exportable. Archive is "not currently training", not a lock.
 */
export async function archiveProfile(
  exec: Executor,
  owner: OwnerScope,
  publicId: string,
): Promise<ArchivedRow | null> {
  return writeArchivedAt(
    exec,
    and(isLiveProfile(publicId, owner), isOwnerOf(owner)) as SQL,
    sql`COALESCE(${schema.profiles.archivedAt}, now())`,
  );
}

/**
 * Restore ONE live profile inside `scope`. **ANY member, by decision M1** _(maintainer, 2026-11-06)_.
 *
 * 🔴 **A plain `HouseholdScope`, and the asymmetry with `archiveProfile` is deliberate.** Archiving
 * takes an athlete off everyone's picker; restoring puts one back, which is the recovery action. The
 * scenario the split exists for is a gym-floor one: the owner archives the wrong kid at home,
 * practice starts, and the other adult must be able to fix it without finding the owner. Requiring
 * owner authority to UNDO an owner's mistake is the failure mode, not the protection.
 *
 * No owner conjunct, therefore — and a mutation patch adds one so that absence is a proved decision
 * rather than a forgotten line. ⚠️ **That patch must change the SQL, not the type:** `db:mutations`
 * runs `verify.ts` under `tsx`, where a type-only edit is erased at runtime and the gate would stay
 * green on a vacuous proof.
 *
 * Restoring an already-live athlete is a harmless no-op: the row matches, `archived_at` is set to
 * `NULL` over `NULL`, one row comes back. The action's Undo path relies on that — it may fire twice.
 */
export async function restoreProfile(
  exec: Executor,
  scope: HouseholdScope,
  publicId: string,
): Promise<ArchivedRow | null> {
  return writeArchivedAt(exec, isLiveProfile(publicId, scope) as SQL, sql`NULL`);
}

/**
 * What `createProfile` answers. `refused` and `full` are both "no row was created", but they are not
 * the same event and the DAL maps them to different copy: `refused` is a key that belongs to another
 * household (or to a soft-deleted row), `full` is this household's own quota.
 */
export type CreateProfileResult =
  | { ok: true; publicId: string }
  | { ok: false; reason: 'refused' | 'full' }
  /**
   * PROF-1 a-1d. **A warning, not a refusal** — the caller may resubmit with
   * `acknowledgedDuplicate` and the add proceeds.
   *
   * 🔴 **`atCap` rides along because the UI must not offer a button the endpoint will reject.** The
   * duplicate check runs BEFORE the quota (so an archived twin can be restored by a household that is
   * full — restore needs no slot), which means a household at the cap sees the warning first. Without
   * this flag the screen would offer "Add another", and that resubmit would die on `full`.
   */
  | { ok: false; reason: 'duplicate'; match: NameMatch; atCap: boolean };

/**
 * Create one athlete in `scope` — **replay-first** (PROF-1 a-1, decision D2).
 *
 * `HouseholdScope`, not `OwnerScope`: **any member adds** (§ Role authority). Archive is the
 * owner-only act; adding is not.
 *
 * ## The order, and why each step is where it is
 *
 * 0. **(In `createProfile`, before this body runs:)** a transaction, and the household-athletes lock.
 *    So "before anything else" below means before anything else IN THIS BODY, and a replay now also
 *    waits on the lock and reads the household row first.
 * 1. **Look up the `client_id` inside the scope, BEFORE anything else.** A double submit, a replayed
 *    pre-hydration POST and an offline flush all arrive as the same key, and all three must return
 *    the FIRST row rather than mint a twin. Reading first also means a replay costs one indexed point
 *    read and no write.
 * 2. **The duplicate-name fold (a-1d), BEFORE the quota.** 🔴 **That order is deliberate and was
 *    contested.** Quota-first reads more naturally, but an archived twin occupies a slot — so a full
 *    household re-adding an archived `Zoë` would be told "write to us" instead of being offered
 *    **Restore, which needs no slot at all.** Duplicate-first keeps the one recovery that works
 *    reachable. The price is that the warning can appear to a household that is full, which is why
 *    the result carries `atCap` and the screen hides "Add another" when it is set.
 *    ⚠️ **Skipped entirely when the caller acknowledges**, and the acknowledgement is compared to
 *    `foldName(name)` so consent to "Ada" cannot wave "Bea" through.
 * 3. **The quota, after the replay check and before the insert.** That order is the whole subtlety:
 *    a household at the cap replaying a key it already used must still get `ok`, because that request
 *    creates nothing. Checking first would turn a retry into a refusal at exactly the moment the
 *    parent's connection is flaky.
 * 4. **Insert, `ON CONFLICT (client_id) DO NOTHING`**, then **re-read through the same scoped
 *    lookup**. The conflict path is reached when the key is already spent — by this household (a
 *    race with step 1) or by another one, since `uq_profiles_client_id` is global and non-partial.
 *    The re-read is what tells those apart: it returns a row only if the key is *ours*.
 *
 * 🔴 **Steps 1 and 4 are the same function, and that is the isolation boundary.** See
 * `profileByClientId`'s docblock for what a lost `inHousehold` costs — it is A's `public_id` handed
 * to B, which a row-count proof cannot see.
 *
 * ⚠️ **`refused` is the honest answer for a soft-deleted row too.** The key is spent and the index is
 * non-partial, so a replay cannot resurrect it; saying so beats silently minting a second athlete
 * under a key the parent believes they already used.
 *
 * ## ⚠️ What the duplicate warning does NOT promise
 *
 * **It is advisory, not an invariant.** Since the household lock (`createProfile`, below), two
 * requests with DIFFERENT keys and the same name are serialized, so the second one IS warned; but the
 * warning is still something a parent can acknowledge past, and nothing in the schema enforces it. A
 * unique index on a folded name is impossible, because "Add another" is a *feature*: two cousins
 * really can both be Ada. Nothing here should be described as preventing duplicates; it warns about
 * them.
 *
 * This body runs only under `createProfile`'s lock. It is kept as its own function with its statement
 * order preserved, and the mutation patches that target it are re-cut whenever its text changes (the
 * e2e athlete-slots fix added `athleteCap`). ⚠️ So its inner comment on the
 * `excludeClientId` race ("real against a pooled Neon") is now history: the lock serializes a
 * same-key twin, which returns at step 1. The exclusion stays as defence in depth.
 */
async function addProfile(
  exec: Executor,
  scope: HouseholdScope,
  input: {
    name: string;
    kind: ProfileKind;
    clientId: string;
    /** The FOLDED name the caller was warned about, if they are re-confirming. */
    acknowledgedDuplicate?: string;
  },
  /** The household's athlete cap, from `createProfile` (validated there). */
  athleteCap: number,
): Promise<CreateProfileResult> {
  const existing = await profileByClientId(exec, scope, input.clientId);
  if (existing) return { ok: true, publicId: existing.publicId };

  // Step 2 — the duplicate fold. `acknowledgedDuplicate` is the FOLDED name the caller was warned
  // about, so an acknowledgement of "Ada" does not wave "Bea" through on stale consent.
  if (input.acknowledgedDuplicate !== foldName(input.name)) {
    // ⚠️ `excludeClientId` is this caller's OWN key. A concurrent same-key twin that loses the race
    // to step 1 but wins it to step 2 must not be told "duplicate" by the row its own twin just
    // inserted — it falls through to steps 3-4 and returns that row's id.
    //
    // 🔴 **THIS ARGUMENT HAS NO MUTATION PATCH, deliberately.** One was written and stayed GREEN:
    // the replay lookup above returns at step 1, so the exclusion is never consulted sequentially,
    // and the interleaving it actually guards — a twin inserting BETWEEN those two reads — cannot
    // be staged in single-connection PGlite. It is real against a pooled Neon, so the argument
    // stays; what does not ship is a patch that reddens nothing, since `db:mutations` exists to
    // catch exactly that. ⚠️ The ORDERING is a different question and DOES have a patch (`30`):
    // once a second athlete of the same name exists, the exclusion can no longer rescue a replay.
    const match = await findNameMatch(exec, scope, foldName(input.name), {
      excludeClientId: input.clientId,
    });
    if (match) {
      const atCap = (await countProfilesIn(exec, scope)) >= athleteCap;
      return { ok: false, reason: 'duplicate', match, atCap };
    }
  }

  if ((await countProfilesIn(exec, scope)) >= athleteCap) {
    return { ok: false, reason: 'full' };
  }

  await insertProfileOwnedBy(exec, scope, input);

  const created = await profileByClientId(exec, scope, input.clientId);
  return created ? { ok: true, publicId: created.publicId } : { ok: false, reason: 'refused' };
}

/**
 * Add an athlete, under the household's athletes lock (tech-debt: "The athlete cap is a
 * count-then-insert"; plan: docs/plans/td-athlete-cap-lock.md).
 *
 * `addProfile` reads the count and then inserts. Unlocked, N adds at once from one household all read
 * `count < MAX_HOUSEHOLD_ATHLETES` and all insert (the limiter fails open, so it never bounded that).
 * This takes `pg_advisory_xact_lock(ADVISORY_LOCK.householdAthletes, …)` first, as `newItem` does for
 * its items (#605), through a household row read `FOR KEY SHARE` (#714 and this fix), so a second
 * add at the same moment waits, then counts the first add's committed row; a same-key twin finds its
 * twin's row at the replay step. That is why the replay lookup runs AFTER the lock, not before it.
 *
 * ⚠️ **No `isolationLevel` option.** The default READ COMMITTED gives each read after the lock a fresh
 * snapshot that includes the waited-on add. Under REPEATABLE READ the snapshot would predate the wait
 * and the cap would be walked past again.
 *
 * ## The cap is an argument, defaulting to production's
 *
 * `athleteCap` is `MAX_HOUSEHOLD_ATHLETES` unless the caller passes one. The app's one caller
 * (`createAthlete`) passes `householdAthleteCap()`, which raises it only while the test session
 * bypass is armed, so the e2e household has room for retries (tech debt: "The e2e suite spends
 * about 22 of its household's 25 athlete slots"; plan `docs/plans/td-e2e-athlete-slots.md`).
 *
 * - 🔴 **It is a separate argument, never a field of `input`**: `profile-actions.ts` builds `input`
 *   from the request, so a cap there would be one a caller could send.
 * - 🔴 **It fails closed.** Absent or `undefined` means production's cap; anything else that is not
 *   a safe integer of at least 1 (`null`, `NaN`, `Infinity`, `2.5`) throws, because `count >= NaN`
 *   is false and the quota would silently never bind (the state mutation patch `22` exists for).
 */
export async function createProfile(
  exec: Executor,
  scope: HouseholdScope,
  input: Parameters<typeof addProfile>[2],
  { athleteCap = MAX_HOUSEHOLD_ATHLETES }: { athleteCap?: number } = {},
): Promise<CreateProfileResult> {
  if (!Number.isSafeInteger(athleteCap) || athleteCap < 1) {
    throw new Error(`createProfile: athleteCap must be a whole number of at least 1`);
  }
  return exec.transaction(async (tx) => lockedCreate(tx, scope, input, athleteCap));
}

async function lockedCreate(
  exec: Executor,
  scope: HouseholdScope,
  input: Parameters<typeof addProfile>[2],
  athleteCap: number,
): Promise<CreateProfileResult> {
  // The wait below is bounded: a stuck holder cannot keep this request queued (`setLocalLockTimeout`).
  await setLocalLockTimeout(exec);
  // Held until the transaction ends. Reached through the household row, so the tenant id is never
  // unwrapped here. No row means the household is gone: `refused`, so the count never runs without
  // the lock.
  //
  // 🔴 **`FOR KEY SHARE` on the household row: an erasure mid-call answers `refused`, never a 23503**
  // (as `newItem` does, #714). The erasure core holds the household `FOR UPDATE` before it deletes it;
  // a plain read would see the row, and the profile insert would then fail its foreign key once the
  // erasure commits. With the row lock this read waits, re-checks under READ COMMITTED and finds no
  // row. No deadlock: the core never takes this advisory lock, and `profiles` references only
  // `households`, which this transaction already holds compatibly, so the insert waits on nothing the
  // core holds. The `client_id` arbiter does not wait on it either: the core's row locks are
  // lock-only (a dirty-snapshot check ignores them), and the core deletes nothing until it holds the
  // household row this read keeps in KEY SHARE. The wait is bounded by the `lock_timeout` above
  // (past it, 55P03).
  const locked = await exec
    .select({
      locked: sql`pg_advisory_xact_lock(${ADVISORY_LOCK.householdAthletes}, hashint8(${schema.households.id}))`,
    })
    .from(schema.households)
    .where(householdRowIs(scope))
    .for('key share');
  if (locked.length !== 1) return { ok: false, reason: 'refused' };
  return addProfile(exec, scope, input, athleteCap);
}
