# When a migration changes what an old proof pins

A migration reaches production before the code written with it. So on a PR that adds one, CI's `migrate-upgrade`
runs the **base's** `db:verify --last-deploy`, race cases and PGlite test files on the PR's migrations
([plan](../../../../docs/plans/beta1-g2-cd5-last-deploy-run.md), spec CD5). Red means the code in production would
break on this migration, or that an old proof pins something the migration changes on purpose.

**A new table needs no entry, whatever its keys do**, and an entry for one is refused as unmatched: the proofs that list tables leave
it out and say so. The one exception is a key into `movements` that doesn't abort a delete (the last section).

A PR that changes `packages/db` also gets a planted table. Red there means a proof lists every table and doesn't pass its rows
through `knownRows`, so the next migration that adds a table would fail.

## The file

`<migration tag>.json`, in this folder, in the migration's own PR. One entry for each thing that changes:

```json
[
  {
    "key": "sessions_deleted_by_household_members_id_fk",
    "why": "The old erasure deletes sessions before members, so …"
  },
  {
    "proof": "weekday-check-not-validated",
    "why": "The CHECK refuses the same new rows before and after"
  }
]
```

- **`key`**: a new foreign key between two tables the old code knows. `why` says what the old erasure does when it meets it. A key
  that the old code's schema already declares is refused.
- **`proof`**: an id in `ACCEPTING_PROOFS` (`../verify/last-deploy.ts`). **The proof has to accept the new state on `main` first**,
  because the code that runs is the base's: `accepts('<id>', <the database is in the new state>)`, or `assertNotYetValidated` (`../verify/schema.ts`) for a
  constraint that a later migration validates. Every other run stays strict. The migration's PR then removes the id and the old half of the proof.

An entry that matches nothing is red. Each one is a warning on the PR's checks page, and a key's line shows its parent and what it does
on a delete, for the reviewer to judge its `why`. A new table's key that doesn't stop a delete is printed too.

## Anything else that is red

An old writer, a race case, a test file or a fixture that the migration breaks has no exception. Change the code on `main` first,
let it reach production, then merge the migration. A set-null key into `movements` is one of these: the
legacy-movements correction refuses to run beside it.

**Not supported yet:** a migration that drops or renames a foreign key the old code declares. It is always red, because the key can't leave
`schema.ts` before the migration that drops it (`docs/tech-debt.md`). Extend the check in a PR of its own first.

A `.json` file is read only while its migration is new. It can be deleted once production serves that migration.
