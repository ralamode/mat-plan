# When a migration changes what an old proof pins

A migration reaches production before the code written with it. So on a PR that adds one, CI's `migrate-upgrade`
runs the **base's** `db:verify --last-deploy`, race cases and PGlite test files on the PR's migrations
([plan](../../../../docs/plans/beta1-g2-cd5-last-deploy-run.md), spec CD5). Red means the code in production would
break on this migration, or that an old proof pins something the migration changes on purpose.

**A new table needs nothing here**, as long as its keys abort a delete. The proofs that list tables leave it out and say so.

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
  because the code that runs is the base's: `accepts('<id>', <the database is in the new state>)`, or `assertNotYetValidated` for a
  constraint that a later migration validates. Every other run stays strict. The migration's PR then removes the id and the old half of the proof.

An entry that matches nothing is red. Each one is a warning on the PR's checks page, for the reviewer to judge its `why`.

## Anything else that is red

An old writer, a race case, a test file or a fixture that the migration breaks has no exception. Change the code on `main` first,
let it reach production, then merge the migration. A set-null key into `movements` is one of these: the
legacy-movements correction refuses to run beside it.

Files here are read only while their migration is new. An old one can be deleted.
