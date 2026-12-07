# Tech debt: `db:verify` proves every global movement is curated, not only the ones the resolver returned

**Backlog:** [tech-debt.md](../tech-debt.md) → "The TEN-2c membership assertion is scoped to
resolver-touched rows; the table-wide form may now hold" (Tech-Debt (Beta 1), rank 5). Lane upkeep;
one `db:mutations` number from its block (650–669), confirmed with the board before it is taken.
Branch for the build: `test/td-ten-2c-table-wide-membership`.

_Roadmap alignment (2026-12-06): advances no backlog row; strengthens `TEN-2c`'s proof and gates
nothing. `TEN-2c-1` is unchanged: this proves the fixtures database, not production, so its "re-measure
immediately before the invite" stands. Checked against the private roadmap: a later source of curated
global rows would have to join the library test below, which is the tripwire this adds. Nothing else to
add here._

## Goal

`db:verify`'s TEN-2c END-STATE MEMBERSHIP (`packages/db/scripts/verify.ts`, "(4/4)") asserts that
every **global** `movements` row _the resolver returned this run_ is curated: an exact member of
`MOVEMENT_SEED_PUBLIC_IDS`, or a test-library row (`isFixtureLibraryRow`). The invariant it is named
for is wider: **the global namespace holds only the curated catalog**, whoever wrote the row. The
scoped form was all that held while V1-1b's raw-SQL backfill simulation left a global row behind;
since 2026-11-30 that simulation deletes its row once its proofs have run. This PR adds the
table-wide assertion beside the scoped one and gives it a mutation that shows it can fail.

## The probe (2026-12-06, PGlite, local; nothing committed)

`db:verify` on its own throwaway PGlite database, with temporary log lines at three points. Production
was not touched.

| Point                                         | `movements` rows | global | of which library | seed (old built-ins) | global, neither |
| --------------------------------------------- | ---------------: | -----: | ---------------: | -------------------: | --------------: |
| at (4)'s `allMovements` read                  |               47 |     24 |               24 |                    0 |           **0** |
| right after (4/4)                             |               47 |     24 |               24 |                    0 |           **0** |
| end of run (after the six `verify/*` modules) |               47 |     24 |               24 |                    0 |           **0** |

So the table-wide form holds today. A second run removed V1-1b's cleanup (the five lines that delete
the row it minted and assert the delete) and added the table-wide assertion: **the new assertion was
the first failure** (`back_squat`, the row the simulation mints). Nothing earlier in the file catches
that row, and the scoped (4/4) stays green under it, because the resolver never returns it.

## Acceptance

- `db:verify` asserts, at (4/4), that no global `movements` row is outside the curated catalog, across
  the whole table.
- The scoped (4/4) assertion and its anti-vacuity check stay as they are (see Decisions, D2).
- A new mutation patch leaves a stray global row in place, and `db:mutations` reports it RED on the new
  assertion's message, not on another one.
- The comments that say the table-wide form is "not asserted here (unprobed)" are updated, and the
  tech-debt entry is closed.

## File-by-file changes

| Path                                                             | Change | What & why                                                                                                   |
| ---------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------ |
| `packages/db/scripts/verify.ts`                                  | EDIT   | The table-wide assertion beside (4/4); the two comments that say it is not asserted; the section's `✓` line. |
| `packages/db/scripts/mutations/6NN-stray-global-survives.patch`  | NEW    | Removes V1-1b's delete of the row it minted, and that delete's assertion.                                    |
| `packages/db/scripts/mutations/6NN-stray-global-survives.expect` | NEW    | The new assertion's message (a substring of what `db:verify` prints).                                        |
| `packages/db/scripts/mutations/README.md`                        | EDIT   | One table row: what the patch breaks and what must go red.                                                   |
| `docs/tech-debt.md`                                              | EDIT   | The entry is closed, with a dated note.                                                                      |
| `docs/changelog/<date>-test-td-ten-2c-table-wide-membership.md`  | NEW    | The fragment.                                                                                                |

### `verify.ts`

The assertion goes directly after the scoped (4/4) one, and reuses what (4) already computed:
`appAuthored` is exactly "neither a member of `MOVEMENT_SEED_PUBLIC_IDS` nor a library row", so the
table-wide set is its global part. No new query, no second copy of the curated test.

```ts
assert.deepEqual(
  appAuthored
    .filter((m) => m.householdId === null)
    .map((m) => m.slug)
    .sort(),
  [],
  'TEN-2c END-STATE MEMBERSHIP, TABLE-WIDE: no GLOBAL movements row is outside the curated catalog ' +
    '(an exact member of MOVEMENT_SEED_PUBLIC_IDS, or a test-library row), whoever wrote it. The scoped ' +
    'assertion above covers only rows the resolver returned; a raw-SQL fixture or another writer that ' +
    'leaves a row in the shared namespace fails here',
);
```

- **Anti-vacuity is already there:** (1/4) asserts `curated.length > 0`, and `allMovements` holds 24
  global rows on the probe. An empty table would fail (1/4) first.
- **Where it reads:** `allMovements` is read at (4); between that read and (4/4) the section only
  reads. The probe saw identical counts at both points. The plan reuses the read rather than adding a
  fresh one; a later edit that writes between them would need a fresh read, and the comment says so.
- **Comments:** at (4) ("so the table-wide form may now hold; it is not asserted here (unprobed)") and
  above (4/4) ("SCOPED TO RESOLVER-TOUCHED ROWS … The table-wide invariant was left to `TEN-2c-1` …
  and is not asserted here") become: the table-wide form is asserted below as of this PR, on the
  fixtures database. `TEN-2c-1` still owns production, where `db:verify` never runs.
- **The `✓` line** names both forms.

### The mutation

The break the probe already ran, in patch form: V1-1b's backfill simulation stops deleting the row it
minted. That is the realistic way the invariant breaks in this file (it was the state before
2026-11-30), and the probe showed the new assertion is its first failure. The patch removes:

```ts
const deletedMovements = await db
  .delete(schema.movements)
  .where(eq(schema.movements.id, stEntry.movementId!))
  .returning({ id: schema.movements.id });
assert.equal(deletedMovements.length, 1, 'V1-1b backfill: the row it minted is removed');
```

The `.expect` is the opening words of the new message, `TEN-2c END-STATE MEMBERSHIP, TABLE-WIDE`.
The number comes from upkeep's block once the board confirms it.

## Decisions

- **D1. One table-wide assertion at (4/4), not an end-of-run one as well.** The probe found zero
  strays at the end of the run too, so a second assertion after the six `verify/*` modules would also
  hold, and would cover rows those modules commit. It is left out to keep this PR to the one assertion
  the tech-debt entry names; the review may argue it in.
- **D2. The scoped (4/4) stays.** The table-wide form implies its membership half, but the scoped
  block also carries the anti-vacuity check that the resolver _did_ return a global row this run. That
  check is what proves global-first resolution ran, and the table-wide form cannot say it. Removing the
  scoped assertion would thin a proof to make room for a stronger one; keeping both costs four lines.
- **D3. Reuse `appAuthored`, not a fresh query or a re-typed predicate.** The curated test is
  `isFixtureLibraryRow` plus `MOVEMENT_SEED_PUBLIC_IDS` in one place already. A second copy is how the
  two drift (the repo's single-source rule).
- **D4. The mutation patches `verify.ts`, not a writer.** The two production writers cannot make a
  clean stray: `insertMovementOwnedBy` with a NULL household makes the resolver's re-read throw a plain
  `Error` first (the mutations README records this for patch `06`), and `seedCatalog` writes only
  the library it is given. A fixture patch has precedent (`02`, `602`).

## Test plan

- `pnpm db:verify` green (through the heavy-run slot).
- `pnpm --filter @mat-plan/db db:mutations --only 6NN` reports `RED (expected)` on the new message.
- CI's sharded `mutations` jobs run every patch (the change touches `packages/db`).
- `pnpm status:check`, `guides:check` (no guide owns `verify.ts`; the check confirms it).

## Risks / rollback

- **A future fixture that leaves a non-curated global row goes red here.** That is the point. The fix
  is to clean up or roll back the fixture, or, for a new source of curated rows, to extend the library
  test, never to scope this assertion back down.
- **The library changes.** `isFixtureLibraryRow` reads `CATALOG_FIXTURE`, so a new library row is
  curated automatically.
- Rollback: revert the PR. Nothing outside `db:verify` and its mutations changes.

## Out of scope

- Production. `TEN-2c-1`'s re-measure before the invite, and `movements-ownership-2026-10-11`'s
  report, stay as they are.
- An end-of-run assertion (D1).

## Open questions

- The `db:mutations` number, from upkeep's block 650–669 (none used yet): asked of the board.

## Review-response log (adversarial panel)

> Panel cost: (filled in after the review)
> Models: high-stakes no · correctness: opus

One lens, correctness, as the board asked. Findings and their verdicts go here.
