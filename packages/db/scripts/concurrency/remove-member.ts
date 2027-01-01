import assert from 'node:assert/strict';

import { HOUSEHOLD_ROLE, newId } from '@mat-plan/shared';
import { and, eq, isNull } from 'drizzle-orm';

import { type Database, schema } from '../../src/client';
import { householdScopeForScript } from '../../src/writers/household-scope-script';
import { insertHouseholdMember } from '../../src/writers/ownership';
import { appliedMigrations, checkoutMigrations } from '../corrections/registry';
import {
  ASKED_BY_MAINTAINER,
  REMOVE_MEMBER_ENV,
  runRemoveMember,
} from '../corrections/remove-member';
import { lineText } from '../corrections/summary';

import { inFlight, type RaceCase, waitUntilBlocked } from './harness';

/**
 * **A group's two admins removed at once** (`MEMBER-1` PR 2; plan
 * `docs/plans/member-1-remove-an-adult.md`, § Test plan). Each removal alone leaves an admin; both
 * together would leave none, and nobody could reach the group's records. The second waits for the
 * first at the household row, reads the memberships after it commits, and refuses.
 *
 * The first runs inside a transaction its session holds open (its own is then a savepoint), so the
 * second is seen blocked by it before it commits.
 */
const T = 'MEMBER-1 race';

/** `case` is who asks: each admin about the other (the maintainer's to run), or each for themselves. */
function twoAtOnce(name: string, asker: (target: string) => string, tag: string): RaceCase {
  return {
    name,
    async run(ctx) {
      const setup = await ctx.open('the setup');
      const publicId = newId();
      const [group] = await setup.db
        .insert(schema.households)
        .values({ publicId, name: 'Two Admins' })
        .returning({ id: schema.households.id });
      const scope = householdScopeForScript(group!.id);
      const accounts = [`user_race${tag}one`, `user_race${tag}two`] as const;
      for (const clerkUserId of accounts) {
        await insertHouseholdMember(
          setup.db,
          scope,
          { publicId: newId(), clerkUserId, role: HOUSEHOLD_ROLE.owner },
          { kind: 'byHand' },
        );
      }

      const remove = async (db: Database, account: string, expect?: string) => {
        const lines = await runRemoveMember(db, {
          apply: expect !== undefined,
          flags: new Set(),
          env: {
            [REMOVE_MEMBER_ENV.household]: publicId,
            [REMOVE_MEMBER_ENV.account]: account,
            [REMOVE_MEMBER_ENV.askedBy]: asker(account),
            [REMOVE_MEMBER_ENV.expect]: expect,
          },
          // Any local URL: the statements run on the session's own connection.
          targetUrl: 'postgres://localhost:5432/race',
          migrations: { applied: appliedMigrations, checkout: checkoutMigrations },
          print: () => {},
        });
        return lines.map(lineText).join('\n');
      };
      const expected = async (account: string) => {
        const text = await remove(setup.db as Database, account);
        const found = new RegExp(`${REMOVE_MEMBER_ENV.expect}=(\\S+)`).exec(text)?.[1];
        assert.ok(found, `${T}: the dry run prints what --apply restates (${text})`);
        return found;
      };
      const [firstExpect, secondExpect] = [
        await expected(accounts[0]),
        await expected(accounts[1]),
      ];

      const first = await ctx.open('the first removal');
      const second = await ctx.open('the second removal');
      let release!: () => void;
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      let hidden!: () => void;
      const firstDone = new Promise<void>((resolve) => {
        hidden = resolve;
      });
      const held = inFlight(
        first.db.transaction(async (tx) => {
          await remove(tx as unknown as Database, accounts[0], firstExpect);
          hidden();
          await released;
        }),
      );
      await Promise.race([
        firstDone,
        held.promise.then(() => assert.fail(`${T}: the first removal ended before it was held`)),
      ]);

      const other = inFlight(remove(second.db as Database, accounts[1], secondExpect));
      try {
        await waitUntilBlocked(
          setup,
          second,
          first,
          other,
          `${T}: the second removal waits for the first`,
        );
      } finally {
        release();
      }
      await held.promise;
      await assert.rejects(
        other.promise,
        /leave the group with no admin/,
        `${T}: the second removal finds itself about the last admin and refuses`,
      );

      const left = await setup.db
        .select({ account: schema.householdMembers.clerkUserId })
        .from(schema.householdMembers)
        .where(
          and(
            eq(schema.householdMembers.householdId, group!.id),
            isNull(schema.householdMembers.deletedAt),
          ),
        );
      assert.deepEqual(
        left,
        [{ account: accounts[1] }],
        `${T}: exactly one admin is left, the one the second removal named`,
      );
    },
  };
}

export const REMOVE_MEMBER_RACE_CASES: readonly RaceCase[] = [
  twoAtOnce(
    'remove-member: two admins removed at once, each at the other’s request, leave one',
    () => ASKED_BY_MAINTAINER,
    'each',
  ),
  twoAtOnce('remove-member: two admins leaving at once leave one', (target) => target, 'leave'),
];
