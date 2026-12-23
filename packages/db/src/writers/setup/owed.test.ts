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

describe('the 13+ statement: owed by the create-household correction (13+ PR 5b)', () => {
  it.todo('create-household refuses once the setup tick ships, on a trigger the PR names');
});

describe('the 13+ statement: owed by the join writer, when it is built', () => {
  it.todo("the joining adult's membership insert writes the current version and now()");
  it.todo('a join with a version that is not the current one is refused, and writes no row');
});
