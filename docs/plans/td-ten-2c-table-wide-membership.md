# Tech debt: `db:verify` checks every global movement in the table, not only the ones the resolver returned

**Backlog:** [tech-debt.md](../tech-debt.md) → "The TEN-2c membership assertion is scoped to
resolver-touched rows; the table-wide form may now hold" (Tech-Debt (Beta 1), rank 5). Lane upkeep;
`db:mutations` number 650, the first of its block (650–669), confirmed by the board 2026-12-07.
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

⚠️ **Table-wide, at one point in the run.** The check reads the table as (4) reads it
(`verify.ts:5257`, of 9,148 lines). It covers every row written before that point, by any writer. It
does **not** cover the ~3,770 inline lines after it, two of which plant forbidden global rows and
clean them up (`ten-2b_order_probe`, 5472–5481, asserts its delete at 5506; `ten2b_baseline_probe`,
5709–5718, deletes at 5732 unasserted), nor the seven module calls at the end (9140–9146). Three module checks run before (4)
(`verifyCatalogMigrationFacts`, `verifyCatalogSeedOnAFreshDatabase`, `verifySeedOnAFreshDatabase`,
254–260), so anything they leave is covered. The assertion's message says where it reads.

## The probe (2026-12-06, PGlite, local; nothing committed)

`db:verify` on its own throwaway PGlite database, with temporary log lines at three points. Production
was not touched.

| Point                                     | `movements` rows | global | of which library | seed (old built-ins) | global, neither |
| ----------------------------------------- | ---------------: | -----: | ---------------: | -------------------: | --------------: |
| at (4)'s `allMovements` read              |               47 |     24 |               24 |                    0 |           **0** |
| right after (4/4)                         |               47 |     24 |               24 |                    0 |           **0** |
| end of run (after the seven module calls) |               47 |     24 |               24 |                    0 |           **0** |

So the table-wide form holds today. A second run removed V1-1b's cleanup (the five lines that delete
the row it minted and assert the delete) and added the table-wide assertion: **the new assertion was
the first failure** (`back_squat`, the row the simulation mints). Nothing earlier in the file catches
that row, and the scoped (4/4) stays green under it, because the resolver never returns it.

## Acceptance

- `db:verify` asserts, at (4/4), that no global `movements` row in the table as (4) read it is outside
  the curated catalog, and its message says so.
- The scoped (4/4) assertion and its anti-vacuity check stay as they are (see Decisions, D2).
- A new mutation patch leaves a stray global row in place, and `db:mutations` reports it RED on the new
  assertion's message, not on another one.
- **Every existing patch still reddens its own `.expect`.** The new assertion could take the first
  failure from a seed or catalog patch that leaves a stray global row before (4) but fails later today
  (`seedCatalog` writes rows that stay in the table through `seed(asPg, { fixtures: true })` at
  267/593/610, before (4), and again at 9145). The evidence is CI's full sharded `mutations` run plus
  `mutations-total`, not `--only`.
- The comments that say the table-wide form is "not asserted here (unprobed)" are updated, and the
  tech-debt entry is closed.

## File-by-file changes

| Path                                                             | Change | What & why                                                                                                   |
| ---------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------ |
| `packages/db/scripts/verify.ts`                                  | EDIT   | The table-wide assertion beside (4/4); the two comments that say it is not asserted; the section's `✓` line. |
| `packages/db/scripts/mutations/650-stray-global-survives.patch`  | NEW    | Removes V1-1b's delete of the row it minted, and that delete's assertion.                                    |
| `packages/db/scripts/mutations/650-stray-global-survives.expect` | NEW    | The new assertion's message (a substring of what `db:verify` prints).                                        |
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
  'TEN-2c END-STATE MEMBERSHIP, TABLE-WIDE: as (4) read the table, no GLOBAL movements row written ' +
    'before this point, by any writer, is outside the curated catalog (an exact member of ' +
    'MOVEMENT_SEED_PUBLIC_IDS, or a test-library row). The scoped assertion above covers only rows the ' +
    'resolver returned. Rows written after (4) are not seen here',
);
```

- **Anti-vacuity is already there:** (1/4) asserts `curated.length > 0`, and `isFixtureLibraryRow`
  requires `householdId === null`, so at least one global row exists (an empty table fails `TEN-2a
anti-vacuity` at 5272 even earlier). The proof that the assertion can fail is the mutation.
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
The number is 650, the first of upkeep's block (board, 2026-12-07).

**It is a five-line removal, not README "Adding one" step 1's one-line break**, and the README row says
so. No one-line edit works: any change to the delete's `.where` or `.delete` leaves `V1-1b backfill:
the row it minted is removed` to fail first. That assertion is the fixture checking its own cleanup,
not a proof, so it goes with the delete.

## Decisions

- **D1. One table-wide assertion at (4/4), not an end-of-run one as well.** The probe found zero
  strays at the end of the run too, so an end-of-run assertion would hold, and would cover the inline
  code after (4) and the seven module calls. It is deferred to keep this PR to the one assertion the
  tech-debt entry names. It would need its own mutation, a stray left **after** (4), since V1-1b's
  cleanup is caught by (4/4) first. The candidate is removing `verify.ts:5732` (the baseline probe's
  unasserted delete); whether an end-of-run assertion would be its first failure is unprobed. If it is added later, the curated test moves into one helper next to
  `isFixtureLibraryRow` (an `isCuratedMovement(m)`), so D3 still holds.
- **D2. The scoped (4/4) stays, ahead of the table-wide one.** Placed after it, the table-wide check
  implies the scoped `deepEqual` (same predicate, a subset of the rows, no writes in between), so the
  scoped one can only fail when the table-wide one would. It stays first because, as the first failure,
  its message names the **resolver** as the writer, which is the diagnosis that matters. Its
  anti-vacuity `assert.ok` (the resolver did return a global row) is separate and stays either way.
  ⚠️ _Corrected 2026-12-07 (the build's review):_ the reason above is wrong. TEN-2b THE COLUMN IS LIVE,
  earlier at (4), asserts the same predicate over the same rows, so it is the failure that names the
  resolver, and the scoped (4/4) `deepEqual` can never fail first. The order stands; the duplicate is a
  Tech-Debt (Beta 1) row.
- **D3. Reuse `appAuthored`, not a fresh query or a re-typed predicate.** The curated test is
  `isFixtureLibraryRow` plus `MOVEMENT_SEED_PUBLIC_IDS` in one place already. A second copy is how the
  two drift (the repo's single-source rule).
- **D4. The mutation patches `verify.ts`, not a writer.** The two production writers cannot make a
  clean stray: `insertMovementOwnedBy` with a NULL household makes the resolver's re-read throw a plain
  `Error` first (the mutations README records this for patch `06`), and `seedCatalog` writes only
  the library it is given. A fixture patch has precedent (`02`, `602`).

## Test plan

- `pnpm db:verify` green (through the heavy-run slot).
- `pnpm --filter @mat-plan/db db:mutations --only 650` reports `RED (expected)` on the new message.
- CI's sharded `mutations` jobs plus `mutations-total`: every existing patch still reddens its own
  `.expect` (Acceptance).
- `pnpm status:check`, `guides:check` (no guide owns `verify.ts`; the check confirms it).

## Risks / rollback

- **A future fixture that leaves a non-curated global row before (4) goes red here.** That is the
  point. The fix is to clean up or roll back the fixture, or, for a new source of curated rows, to
  extend the library test, never to scope this assertion back down. A stray left **after** (4) is not
  caught (D1), and the message says so rather than implying a whole-run guarantee.
- **The new assertion takes an existing patch's first failure.** Caught by the full CI `mutations` run
  (Acceptance). The fix is to re-point that `.expect` with a README note, as the README does for
  earlier re-aims, never to weaken the new assertion.
- **The library changes.** `isFixtureLibraryRow` reads `CATALOG_FIXTURE`, so a new library row is
  curated automatically.
- Rollback: revert the PR. Nothing outside `db:verify` and its mutations changes.

## Out of scope

- Production. `TEN-2c-1`'s re-measure before the invite, and `movements-ownership-2026-10-11`'s
  report, stay as they are.
- An end-of-run assertion (D1).

## Open questions

None. The `db:mutations` number was the one open question: 650, the first of upkeep's block
(board, 2026-12-07).

## Review-response log (adversarial panel)

> Panel cost: correctness: ~101k tokens · 3m39s
> Models: high-stakes no · correctness: opus

One lens, correctness, as the board asked (Opus, round 1, 2026-12-06: P0 0 · P1 1 · P2 4). It
confirmed against the code: `appAuthored`'s global part is exactly the scoped predicate; nothing writes
between (4)'s read and (4/4); the patch applies and `back_squat` passes (2/4), (3/4) and the scoped
(4/4); no existing patch touches the edited lines; D4's reasoning.

| #    | Finding                                                                                                                                                                                                                                                                                                                                | Verdict                                                                                                                                              |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-1 | The message, Goal, Risks and D1 claimed a whole-run guarantee; the check reads the table at 5257, and ~3,770 inline lines plus seven module calls come after it.                                                                                                                                                                       | **Accepted.** The message, Goal (a ⚠️ paragraph), Acceptance and Risks now say where it reads; D1 gives the real reason (it needs its own mutation). |
| P2-1 | "Six" `verify/*` modules: there are seven calls at the end, and three module checks run before (4).                                                                                                                                                                                                                                    | **Accepted.** The probe table and the Goal say seven, and which run before (4).                                                                      |
| P2-2 | D2's reason was wrong: the anti-vacuity check is its own `assert.ok`, and the scoped `deepEqual` is implied by the table-wide one.                                                                                                                                                                                                     | **Accepted.** D2 keeps it for the real reason: as the first failure it names the resolver as the writer.                                             |
| P2-3 | Acceptance should cover every existing patch: the new assertion could take a seed or catalog patch's first failure.                                                                                                                                                                                                                    | **Accepted.** An Acceptance line, the Test plan and a Risk; the evidence is the full CI run plus `mutations-total`.                                  |
| R2   | Re-check of the fix diff (Opus, round 2): P0 0 · P1 0 · P2 4. D1 claimed no cheap break after (4) exists (`verify.ts:5732` is one); the Goal said both probes assert their cleanup (only one does); the Acceptance cited `seedCatalog` at 257 (rolled back) instead of `seed(…fixtures)` at 267/593/610; the title used a coined term. | **Accepted.** All four reworded; no new P1, so the chain stops.                                                                                      |
| P2-4 | The patch is a five-line removal, against README "Adding one" step 1.                                                                                                                                                                                                                                                                  | **Accepted.** The Mutation section says why no one-line break works, and the README row will say so.                                                 |
