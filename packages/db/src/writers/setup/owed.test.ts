import { describe, it } from 'vitest';

/**
 * The tests the adult's 13+ statement (13+ PR 3, `a13m`, migration 0037) is still owed by its
 * writers (plan: `docs/plans/beta1-audience-13-plus-statement.md` § The writers and readers, § Test
 * plan). Each line is turned into a real test by the PR that proves it, and deleted here in the same
 * PR, so what is left is what has not been proved yet. A to-do list, not skipped tests.
 *
 * JOIN-1 PR 2 proved the join writer's two lines in `scripts/verify/join.ts`, and added its own.
 *
 * Granted to the migrations lane by the board (lane/migrations/a13m-setup-owed): only `it.todo`
 * lines live here.
 */

describe('the 13+ statement: owed by the create-household correction (13+ PR 5b)', () => {
  it.todo('create-household refuses once the setup tick ships, on a trigger the PR names');
});

describe('joining a group: owed by whichever of DEL-1 and JOIN-1 lands second (beta1-join.md J8)', () => {
  it.todo('a join is refused while a deletion of the group is pending');
});

describe('declining an invite: owed by JOIN-1 PR 3, before a screen offers one', () => {
  it.todo('a decline deletes its admission and the invitation at Clerk');
});

describe('joining a group: owed by the first writer that removes or demotes an adult (MEMBER-1)', () => {
  it.todo('a join waits for the removal of the admin who sent the invite, then refuses');
});
