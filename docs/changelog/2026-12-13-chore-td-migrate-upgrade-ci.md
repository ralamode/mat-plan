# CI applies a pull request's migrations over existing rows, not only to an empty database

- **Who it affects:** anyone changing the database schema, the seed, or what installs them.
  - Before, every check applied the migrations to an empty database. A migration that is valid SQL
    and fails only on rows that already exist (a required column added to a table that has rows, a
    uniqueness rule the data breaks) was first run by production's migrate on merge.
  - Now a new CI job, `migrate-upgrade`, does what production does on a merge, on CI's own throwaway
    Postgres: it applies the base branch's migrations, writes the base's test household and programs,
    then applies the pull request's migrations and production's seed on top, and checks that every
    migration in the journal was applied. It logs how many rows each table holds after the base seed,
    and prints a reminder when a new migration rewrites, validates or indexes existing rows.
  - A self-test inside the job proves it can fail for the right reason: a probe column that is green
    on an empty database must fail with SQLSTATE 23502 on the upgrade path.
  - The job runs only when a migration, the seed or their install can change, needs no secret, and is
    not a required check. Timing a migration against production's real rows is still a manual step
    (the plan's second half).
- Plan: [td-neon-branch-rehearsal.md](../plans/td-neon-branch-rehearsal.md), PR 1.
