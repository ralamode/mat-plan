import { HOUSEHOLD_ROLE, isLocalDbHost, uuidSchema } from '@mat-plan/shared';
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';

import type { Database } from '../../src/client';
import { MEMBER_EDGES, type MemberEdge, memberEdgeName } from '../../src/member-edges';
import * as schema from '../../src/schema';
import type { HouseholdScope } from '../../src/scope';
import { type Executor, type Reads, setLocalTimeouts } from '../../src/writers/executor';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { householdMemberInHousehold } from '../../src/writers/ownership';
import { accountIssue, liveMembershipsOf } from './accounts';
import { ADMIT_EMAIL_ENV } from './admit';
import {
  ERASURE_TARGET_ENV,
  erasureTargetIssue,
  type MigrationState,
  migrationIssue,
  PRODUCTION_PIN_PREFIX,
  productionPinLine,
  productionPinned,
} from './erasure-gates';
import { CorrectionRefusal, redactedFailure } from './redact';
import { type CorrectionLine, note, summaryLine } from './summary';

/**
 * **Remove an adult from a group** (`MEMBER-1`; plan `docs/plans/member-1-remove-an-adult.md`; the
 * procedure is runbooks.md → "Remove an adult from a group"). A standing correction, never dated.
 *
 * The write is `deleted_at` and `updated_at` on ONE live `household_members` row. The app's resolver
 * needs a live membership and nothing caches one between requests, so access ends on the adult's next
 * request. Nothing is deleted (D1).
 *
 * | Mode       | Reads                                                                | Writes with `--apply`                    |
 * | ---------- | -------------------------------------------------------------------- | ---------------------------------------- |
 * | (none)     | the household, the account, who asked; `--apply` also `EXPECT`       | hides the account's live membership      |
 * | `--undo`   | the household and `EXPECT`, the membership's `public_id` alone       | un-hides that membership                 |
 * | `--replay` | the same, from a deletion-ledger entry, on a restored database (D6)  | hides that membership again, if it is live |
 *
 * **One transaction:** the household `FOR UPDATE`, then its live memberships `FOR NO KEY UPDATE` in id
 * order. Every check runs under those locks, so two admins removing each other at once cannot both
 * succeed: the second finds itself the last one and refuses (`../concurrency/remove-member.ts`).
 *
 * **What it prints:** fixed sentences, counts and `public_id`s. Never an account id or any input's
 * value; a database error goes through `redactedFailure`.
 */
export const REMOVE_MEMBER_NAME = 'remove-member';

export const REMOVE_MEMBER_FLAG = { undo: '--undo', replay: '--replay' } as const;
export const REMOVE_MEMBER_FLAGS: readonly string[] = Object.values(REMOVE_MEMBER_FLAG);

/** Its own names, so a value left over from `household-claim` never reaches a removal, or back. */
export const REMOVE_MEMBER_ENV = {
  household: 'REMOVE_MEMBER_HOUSEHOLD',
  account: 'REMOVE_MEMBER_ACCOUNT',
  askedBy: 'REMOVE_MEMBER_ASKED_BY',
  expect: 'REMOVE_MEMBER_EXPECT',
} as const;

/** `REMOVE_MEMBER_ASKED_BY` for a case D3 sends to the maintainer: skips who may ask, and the order. */
export const ASKED_BY_MAINTAINER = 'maintainer';

type Mode = 'remove' | 'undo' | 'replay';
type Env = Readonly<Record<string, string | undefined>>;

export type RemoveMemberDeps = {
  apply: boolean;
  flags: ReadonlySet<string>;
  env: Env;
  /** The direct connection string only (`correctionTargetUrl({ kind: 'erasure' })`). */
  targetUrl: string | undefined;
  /** What the database has applied, and what this checkout holds (`migrationIssue`). */
  migrations: { applied: (tx: Reads) => Promise<MigrationState>; checkout: () => MigrationState };
  /** Prints at once, before a failure that follows the commit. */
  print: (line: string) => void;
  /** What a removal does about each row naming the membership; a proof passes a `pending` one. */
  edges?: readonly MemberEdge[];
};

function refuse(message: string): never {
  throw new CorrectionRefusal(message);
}

function modeOf(flags: ReadonlySet<string>): Mode {
  const undo = flags.has(REMOVE_MEMBER_FLAG.undo);
  const replay = flags.has(REMOVE_MEMBER_FLAG.replay);
  if (undo && replay) {
    return refuse(
      `${REMOVE_MEMBER_FLAG.undo} and ${REMOVE_MEMBER_FLAG.replay} do opposite things; name one; nothing changed`,
    );
  }
  return undo ? 'undo' : replay ? 'replay' : 'remove';
}

/** The erasure's target check, reworded: this correction erases nothing. */
const asRemovalRefusal = (issue: string) =>
  issue.replace('nothing erased', 'nothing changed').replace('this erasure', 'this correction');

/**
 * Why this run may not use `targetUrl`, or `null`. A local database is allowed, as `household-claim`
 * allows one; any other target passes the erasure's own check, whose `--apply` needs production's
 * pinned host: a copy of production passes everything else while the adult keeps their access.
 */
function targetIssue(targetUrl: string | undefined, observed: string | null, apply: boolean) {
  if (targetUrl && isLocalDbHost(targetUrl)) return null;
  const issue = erasureTargetIssue(targetUrl, observed, { apply, productionOnly: false });
  return issue === null ? null : asRemovalRefusal(issue);
}

function publicIdOf(raw: string | undefined, name: string): string {
  if (!raw) return refuse(`${name} is not set; nothing changed`);
  const parsed = uuidSchema.safeParse(raw);
  return parsed.success ? parsed.data : refuse(`${name} is not an id; nothing changed`);
}

function accountOf(raw: string | undefined, name: string): string {
  if (!raw) return refuse(`${name} is not set; nothing changed`);
  const issue = accountIssue(raw);
  if (issue === 'shape') return refuse(`${name} is not a Clerk user id; nothing changed`);
  if (issue === 'fixture-remote') {
    return refuse(
      `${name} is the committed test account, on a database that is not local; nothing changed`,
    );
  }
  return raw;
}

/** `<public_id>@<UTC time to the microsecond>`, exactly as the dry run prints it. */
const EXPECT_SHAPE = /^([^@\s]+)@(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)$/;

type Expected = { publicId: string; changedAt: string };

function expectOf(raw: string | undefined): Expected {
  if (!raw) {
    return refuse(
      `--apply needs ${REMOVE_MEMBER_ENV.expect}, which this sitting's dry run printed; nothing changed`,
    );
  }
  const [, id, changedAt] = EXPECT_SHAPE.exec(raw) ?? [];
  if (!id || !changedAt) {
    return refuse(
      `${REMOVE_MEMBER_ENV.expect} is not what a dry run prints (the membership's id, @, and when it last changed); nothing changed`,
    );
  }
  return { publicId: publicIdOf(id, REMOVE_MEMBER_ENV.expect), changedAt };
}

/**
 * A `timestamptz` as fixed-width UTC text, to the microsecond, made by the database. A JavaScript date
 * stops at the millisecond, so it would refuse every apply, and would call two joins a tie that are
 * not. Fixed width, so text order is time order.
 */
const utcText = (column: PgColumn) =>
  sql<string>`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

type Member = {
  id: number;
  publicId: string;
  clerkUserId: string;
  role: string;
  joinedAt: string;
  changedAt: string;
};

const MEMBER_COLUMNS = {
  id: schema.householdMembers.id,
  publicId: schema.householdMembers.publicId,
  clerkUserId: schema.householdMembers.clerkUserId,
  role: schema.householdMembers.role,
  joinedAt: utcText(schema.householdMembers.createdAt),
  changedAt: utcText(schema.householdMembers.updatedAt),
};

type Group = { scope: HouseholdScope; live: Member[]; hidden: Member[] };

/**
 * The group and its memberships; with `lock`, locked in the one order every writer of a membership
 * must take: the household, then its live memberships by id. `FOR NO KEY UPDATE`, because no key
 * changes and a row being written that names a membership must not wait.
 */
async function readGroup(tx: Executor, publicId: string, lock: boolean): Promise<Group> {
  const household = tx
    .select({ id: schema.households.id, deletedAt: schema.households.deletedAt })
    .from(schema.households)
    .where(eq(schema.households.publicId, publicId));
  const [row] = lock ? await household.for('update') : await household;
  if (!row) {
    return refuse('no group with this id is here: erased, or never here; nothing changed');
  }
  if (row.deletedAt !== null) {
    return refuse('this group is hidden, so nobody has access to it; nothing changed');
  }
  const scope = householdScopeForScript(row.id);
  const live = tx
    .select(MEMBER_COLUMNS)
    .from(schema.householdMembers)
    .where(and(householdMemberInHousehold(scope), isNull(schema.householdMembers.deletedAt)))
    .orderBy(schema.householdMembers.id);
  return {
    scope,
    live: lock ? await live.for('no key update') : await live,
    hidden: await tx
      .select(MEMBER_COLUMNS)
      .from(schema.householdMembers)
      .where(and(householdMemberInHousehold(scope), isNotNull(schema.householdMembers.deletedAt)))
      .orderBy(schema.householdMembers.id),
  };
}

/** Q2: whoever asks, a replay included, a group is never left with nobody who can reach its records. */
function lastAdminIssue(live: readonly Member[], target: Member): string | null {
  return live.some((m) => m.id !== target.id && m.role === HOUSEHOLD_ROLE.owner)
    ? null
    : 'this would leave the group with no admin: another adult joins first, or the group asks to be deleted; nothing changed';
}

/** Why this removal may not run (D3's table, Q2), or `null`. */
function removalIssue(live: readonly Member[], target: Member, askedBy: string): string | null {
  if (askedBy !== ASKED_BY_MAINTAINER && askedBy !== target.clerkUserId) {
    const asker = live.find((m) => m.clerkUserId === askedBy);
    if (!asker || asker.role !== HOUSEHOLD_ROLE.owner) {
      return 'the adult who asked is not an admin of this group now; nothing changed';
    }
    // `created_at`, never the id: a couple bound together share it and have no earlier one.
    if (asker.joinedAt >= target.joinedAt) {
      return (
        `the adult who asked did not join before the adult they ask about, so this is the maintainer's to decide ` +
        `(${REMOVE_MEMBER_ENV.askedBy}=${ASKED_BY_MAINTAINER}); nothing changed`
      );
    }
  }
  return lastAdminIssue(live, target);
}

type Left = { name: string; owedBy: string; rows: number };

/** The rows naming `members` that a removal owes something and no code does yet (D7). */
async function pendingLeft(
  tx: Executor,
  edges: readonly MemberEdge[],
  members: readonly Member[],
): Promise<Left[]> {
  const out: Left[] = [];
  for (const edge of edges) {
    if (edge.does !== 'pending') continue;
    const [row] = await tx
      .select({ rows: sql<number>`count(*)::int` })
      .from(edge.table)
      .where(
        inArray(
          edge.column,
          members.map((m) => m.id),
        ),
      );
    if (row && row.rows > 0) {
      out.push({ name: memberEdgeName(edge), owedBy: edge.owedBy, rows: row.rows });
    }
  }
  return out;
}

const leftText = (left: readonly Left[]) =>
  left.map((l) => `${l.rows} ${l.name} row(s), owed by ${l.owedBy}`).join('; ');

/** The one write: exactly one row of this group changes, or the transaction fails. */
async function setHidden(tx: Database, scope: HouseholdScope, target: Member, hide: boolean) {
  const { householdMembers: m } = schema;
  const changed = await tx
    .update(m)
    .set({ deletedAt: hide ? sql`now()` : null, updatedAt: sql`now()` })
    .where(
      and(
        householdMemberInHousehold(scope),
        eq(m.id, target.id),
        hide ? isNull(m.deletedAt) : isNotNull(m.deletedAt),
      ),
    )
    .returning({ id: m.id });
  if (changed.length !== 1) {
    refuse(`${changed.length} memberships would change, not 1; rolled back, nothing changed`);
  }
}

/**
 * What a run found or did. `removed` is whether the membership is hidden once it commits; `stillIn`
 * is whether the account is in the group all the same, through another membership.
 */
type Result = { lines: CorrectionLine[]; left: Left[]; removed: boolean; stillIn?: boolean };

const stands = (lines: CorrectionLine[]): Result => ({ lines, left: [], removed: false });

const removedResult = (what: string, left: Left[]): Result => ({
  lines: [
    summaryLine(
      left.length === 0 ? `${what} Nothing is left.` : `${what} Left: ${leftText(left)}.`,
    ),
  ],
  left,
  removed: true,
});

type Run = {
  tx: Database;
  apply: boolean;
  edges: readonly MemberEdge[];
  /** Whether `--apply` runs against this target; without it, no id or value to copy is printed. */
  appliesHere: boolean;
};

const NOT_HERE = 'Nothing would be written: --apply refuses this target.';

async function remove(
  run: Run,
  group: Group,
  account: string,
  askedBy: string,
  expected: Expected | null,
) {
  const { tx, apply, edges, appliesHere } = run;
  const target = group.live.find((m) => m.clerkUserId === account);
  const past = group.hidden.filter((m) => m.clerkUserId === account);

  if (!apply) {
    if (!target) {
      if (past.length === 0) {
        return stands([summaryLine('This account has never been in this group.')]);
      }
      return removedResult(
        'This account was removed from this group.',
        await pendingLeft(tx, edges, past),
      );
    }
    const lines: CorrectionLine[] = [];
    if (askedBy !== ASKED_BY_MAINTAINER && askedBy !== account) {
      const asker = group.live.find((m) => m.clerkUserId === askedBy);
      if (asker) {
        const order =
          asker.joinedAt === target.joinedAt
            ? 'the two joined at the same moment'
            : asker.joinedAt < target.joinedAt
              ? 'the adult who asked joined first'
              : 'the adult they ask about joined first';
        lines.push(note(`who joined earlier: ${order}`));
      }
    }
    const others = group.live.filter((m) => m.id !== target.id && m.role === HOUSEHOLD_ROLE.owner);
    lines.push(note(`other admins who stay: ${others.length}`));
    const left = await pendingLeft(tx, edges, [target]);
    if (left.length > 0) lines.push(note(`would be left: ${leftText(left)}`));
    const issue = removalIssue(group.live, target, askedBy);
    if (issue) {
      lines.push(note(`would refuse --apply: ${issue}`));
      lines.push(
        summaryLine('This account is in this group, and --apply would refuse (see above).'),
      );
      return stands(lines);
    }
    if (!appliesHere) {
      return stands([...lines, summaryLine(`This account is in this group. ${NOT_HERE}`)]);
    }
    return stands([
      ...lines,
      `would remove membership ${target.publicId}`,
      summaryLine(
        `This account is in this group. To remove it, re-run with ` +
          `${REMOVE_MEMBER_ENV.expect}=${target.publicId}@${target.changedAt} and --apply.`,
      ),
    ]);
  }

  // A re-run of a removal that went through: it hides nothing, so who asked and the last admin no
  // longer apply (the asker may have left since). It only finishes what was left.
  const again = past.find((m) => m.publicId === expected?.publicId);
  if (again) {
    const done = removedResult(
      'This membership was already removed.',
      await pendingLeft(tx, edges, [again]),
    );
    if (target) {
      done.stillIn = true;
      done.lines.unshift(
        note(
          'this account is in the group through another membership, and has access: this run did not touch it',
        ),
      );
    }
    return done;
  }
  if (!target) return refuse('this account has no live membership in this group; nothing changed');
  if (expected?.publicId !== target.publicId || expected.changedAt !== target.changedAt) {
    return refuse(
      `${REMOVE_MEMBER_ENV.expect} is not this account's membership as it is now; re-run the dry run; nothing changed`,
    );
  }
  const issue = removalIssue(group.live, target, askedBy);
  if (issue) return refuse(issue);
  await setHidden(tx, group.scope, target, true);
  return removedResult(
    `✓ removed membership ${target.publicId}: this account's access to the group has ended.`,
    await pendingLeft(tx, edges, [target]),
  );
}

/**
 * Takes back a removal (D2), on the maintainer's word. The row keeps its `public_id`, its join date and
 * its 13+ statement. PR 4 adds one refusal: while the group has an open deletion request made in the
 * app, whose record of who was told this adult would be missing from.
 */
async function undo({ tx, apply, appliesHere }: Run, group: Group, publicId: string) {
  if (group.live.some((m) => m.publicId === publicId)) {
    return refuse('this membership is live, so there is nothing to undo; nothing changed');
  }
  const target = group.hidden.find((m) => m.publicId === publicId);
  if (!target) return refuse('no membership with this id is in this group; nothing changed');
  // A later hidden membership of the same account means they were added back and left again since:
  // bringing this one back would undo that later removal too. Join dates, as `removalIssue` orders.
  if (
    group.hidden.some((m) => m.clerkUserId === target.clerkUserId && m.joinedAt > target.joinedAt)
  ) {
    return refuse(
      'this adult was added back and left again since this removal, so it is out of date; nothing changed',
    );
  }
  if ((await liveMembershipsOf(tx, [target.clerkUserId])).length > 0) {
    return refuse(
      'this account has a live membership already, in this group or another; nothing changed',
    );
  }
  if (!apply) {
    if (!appliesHere) return stands([summaryLine(`This membership is hidden. ${NOT_HERE}`)]);
    return stands([
      `would bring back membership ${publicId}`,
      summaryLine('To bring this adult back, re-run with --apply.'),
    ]);
  }
  await setHidden(tx, group.scope, target, false);
  return stands([
    summaryLine(`✓ brought back membership ${publicId}: this account is in the group again.`),
  ]);
}

/**
 * Removes again, on a restored database, an adult the ledger says was removed (D6): it needs the entry
 * alone, and acts as the maintainer. The last-admin check still holds.
 */
async function replay(run: Run, group: Group, publicId: string) {
  const { tx, apply, edges, appliesHere } = run;
  const hidden = group.hidden.find((m) => m.publicId === publicId);
  if (hidden) {
    const done = removedResult(
      'This membership is already hidden.',
      await pendingLeft(tx, edges, [hidden]),
    );
    done.stillIn = group.live.some((m) => m.clerkUserId === hidden.clerkUserId);
    return done;
  }
  const target = group.live.find((m) => m.publicId === publicId);
  if (!target) {
    const [elsewhere] = await tx
      .select({ id: schema.householdMembers.id })
      .from(schema.householdMembers)
      .where(eq(schema.householdMembers.publicId, publicId));
    if (elsewhere) {
      return refuse(
        'that membership is in another group, so the two ids are from different entries; nothing changed',
      );
    }
    return stands([
      summaryLine(
        'No membership with this id is in this database. Check that the adult joined after the point it was restored to; if not, the id is wrong.',
      ),
    ]);
  }
  const issue = removalIssue(group.live, target, ASKED_BY_MAINTAINER);
  if (issue) {
    return refuse(issue);
  }
  if (!apply) {
    if (!appliesHere) return stands([summaryLine(`This membership is live. ${NOT_HERE}`)]);
    return stands([
      `would remove membership ${publicId} again`,
      summaryLine('To remove this adult again, re-run with --apply.'),
    ]);
  }
  await setHidden(tx, group.scope, target, true);
  return removedResult(
    `✓ removed membership ${publicId} again: this account's access to the group has ended.`,
    await pendingLeft(tx, edges, [target]),
  );
}

/** Reads and checks every input before connecting; no refusal repeats a value. */
function inputsOf({ apply, flags, env }: RemoveMemberDeps) {
  const mode = modeOf(flags);
  const beside = [...Object.values(ERASURE_TARGET_ENV), ADMIT_EMAIL_ENV].find((name) => env[name]);
  if (beside) {
    refuse(
      `${beside} is set, which is another correction's target: unset it first; nothing changed`,
    );
  }
  const household = publicIdOf(env[REMOVE_MEMBER_ENV.household], REMOVE_MEMBER_ENV.household);
  if (mode !== 'remove') {
    const unread = [REMOVE_MEMBER_ENV.account, REMOVE_MEMBER_ENV.askedBy].find((name) => env[name]);
    if (unread) {
      refuse(
        `${unread} is set, and ${REMOVE_MEMBER_FLAG[mode]} does not read it: it takes the group and the membership's id; nothing changed`,
      );
    }
    const membership = publicIdOf(env[REMOVE_MEMBER_ENV.expect], REMOVE_MEMBER_ENV.expect);
    return { mode, household, membership } as const;
  }
  const account = accountOf(env[REMOVE_MEMBER_ENV.account], REMOVE_MEMBER_ENV.account);
  const rawAsker = env[REMOVE_MEMBER_ENV.askedBy];
  const askedBy =
    rawAsker === ASKED_BY_MAINTAINER ? rawAsker : accountOf(rawAsker, REMOVE_MEMBER_ENV.askedBy);
  // A dry run ignores EXPECT, so the closing one is the `--apply` line without its flag.
  const expected = apply ? expectOf(env[REMOVE_MEMBER_ENV.expect]) : null;
  return { mode, household, account, askedBy, expected } as const;
}

/** The dry run: one snapshot that cannot write. */
const DRY_RUN_TRANSACTION = { isolationLevel: 'repeatable read', accessMode: 'read only' } as const;

export async function runRemoveMember(
  db: Database,
  deps: RemoveMemberDeps,
): Promise<CorrectionLine[]> {
  const { apply, migrations, edges = MEMBER_EDGES } = deps;
  let result: Result;
  let pin: CorrectionLine;
  try {
    const before = targetIssue(deps.targetUrl, null, apply);
    if (before !== null) return refuse(before);
    const url = deps.targetUrl ?? refuse('no target; nothing changed');
    const inputs = inputsOf(deps);
    const local = isLocalDbHost(url);
    pin = note(
      local
        ? `${PRODUCTION_PIN_PREFIX}no (a local database, where --apply runs)`
        : productionPinLine(url),
    );
    const body = async (raw: unknown): Promise<Result> => {
      const tx = raw as Database;
      await setLocalTimeouts(tx, '30s');
      if (apply) {
        const [observed] = await tx
          .select({ name: sql<string>`current_database()` })
          .from(sql`(SELECT 1) AS one`);
        const during = targetIssue(url, observed?.name ?? '', apply);
        if (during) return refuse(during);
      }
      // A checkout without the newest migration may not know a table that names a membership.
      const migration = migrationIssue(await migrations.applied(tx), migrations.checkout());
      if (migration) return refuse(`${migration}; nothing changed`);
      const group = await readGroup(tx, inputs.household, apply);
      const run: Run = { tx, apply, edges, appliesHere: local || productionPinned(url) };
      if (inputs.mode === 'remove') {
        return remove(run, group, inputs.account, inputs.askedBy, inputs.expected);
      }
      return (inputs.mode === 'undo' ? undo : replay)(run, group, inputs.membership);
    };
    result = apply ? await db.transaction(body) : await db.transaction(body, DRY_RUN_TRANSACTION);
  } catch (err) {
    throw redactedFailure(REMOVE_MEMBER_NAME, err);
  }
  // Committed. A clean-up that is not built must not read as a removal that rolled back, so what
  // stands is printed first and said again in the failure.
  if (apply && result.removed && result.left.length > 0) {
    deps.print(
      result.stillIn
        ? 'That membership IS hidden, but this account is in the group through another one and still has access.'
        : 'The adult IS removed: that is saved, and their access has ended.',
    );
    refuse(
      `the removal is saved and was not rolled back; what is left is ${leftText(result.left)}`,
    );
  }
  return [...result.lines, pin];
}
