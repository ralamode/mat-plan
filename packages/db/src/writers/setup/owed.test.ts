import { describe, it } from 'vitest';

/**
 * The tests the adult's 13+ statement (13+ PR 3, `a13m`, migration 0037) is still owed by its
 * writers (plan: `docs/plans/beta1-audience-13-plus-statement.md` § The writers and readers, § Test
 * plan). Each line is turned into a real test by the PR that proves it, and deleted here in the same
 * PR, so what is left is what has not been proved yet. A to-do list, not skipped tests.
 *
 * Granted to the migrations lane by the board (lane/migrations/a13m-setup-owed): only `it.todo`
 * lines live here.
 */

describe("the 13+ statement: owed by setup's tick (13+ PR 5, a13t)", () => {
  it.todo('setup with no tick is refused, and writes no row');
  it.todo('setup with a listed version that is not the current one is refused, and writes no row');
  it.todo('setup with a version outside AUDIENCE_STATEMENT_VERSIONS is refused at the zod edge');
  it.todo(
    'a replay carrying the previous version after a bump gets the first answer, with no write',
  );
  it.todo(
    "a replay keeps the first tick's time (written by hand older than now() before the replay)",
  );
  it.todo(
    "insertHouseholdMember takes a required statement ({ version } or { byHand: true }), and stamps the statement's time with now()",
  );
  it.todo('create-household refuses once the setup tick ships, on a trigger the PR names');
  it.todo('a mutation that drops the statement from the owner membership insert goes RED');
});

describe('the 13+ statement: owed by the join writer, when it is built', () => {
  it.todo("the joining adult's membership insert writes the current version and now()");
});
